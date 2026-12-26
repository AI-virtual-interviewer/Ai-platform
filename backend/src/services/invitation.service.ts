import type { FastifyBaseLogger } from "fastify";
import { and, desc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "../db/index.js";
import { emailSends, invitations } from "../db/schema.js";
import { dailyLimits, inviteUrl, sendEmails, willSend, type SendResult } from "./email/index.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * An address mailed this recently is not mailed again. Also longer than any send
 * can take, so an older "sending" row was abandoned by a crash.
 */
const RECENT_MS = 5 * 60 * 1000;
/** Arbitrary id for the Postgres advisory lock that serialises slot claims. */
const EMAIL_SLOT_LOCK = 727_001;

export type Invitation = typeof invitations.$inferSelect;

// What the recruiter sees. The provider's own message stays in the logs.
const ERRORS = {
  rejected: "The email provider rejected this address",
  limit: "Email sending limit reached",
  unavailable: "The email service is unavailable",
  unknown: "We could not confirm this email was sent",
};

interface InviteArgs {
  tenantId: string;
  invitedBy: string;
  emails: string[];
  /** The job for candidate invites, or the role for teammate invites. */
  target:
    | { kind: "candidate"; jobId: string }
    | { kind: "teammate"; inviteRole: "employer_admin" | "employer_viewer" };
  /** Email again even if the last email was sent, unless that was moments ago. */
  resend?: boolean;
  content: (invite: Invitation, url: string) => { subject: string; html: string; text: string };
  log: FastifyBaseLogger;
}

/**
 * Saves invitations and emails them. An address with an open invitation keeps
 * its link: it is mailed again only if the last attempt did not go through, or
 * if `resend` is set.
 *
 * Once the rows are saved this never throws. The links work regardless, so a
 * mail problem is reported per invitation rather than failing the request.
 */
export async function inviteByEmail(
  args: InviteArgs
): Promise<{ invitations: Invitation[]; alreadyInvited: string[] }> {
  const emails = [...new Set(args.emails.map((e) => e.toLowerCase()))];
  const { untouched, claimed, overLimit, slots } = await saveAndClaim(args, emails);
  if (overLimit.length > 0) {
    args.log.warn({ tenantId: args.tenantId, count: overLimit.length }, "daily email limit reached");
  }

  const delivered = await deliver(claimed, slots, args);
  const byEmail = new Map([...untouched, ...overLimit, ...delivered].map((i) => [i.email, i]));
  return {
    invitations: emails.map((email) => byEmail.get(email)!),
    alreadyInvited: untouched.map((i) => i.email),
  };
}

/** One transaction: find or create the rows, and claim daily-limit slots for them. */
async function saveAndClaim({ tenantId, invitedBy, target, resend }: InviteArgs, emails: string[]) {
  return db.transaction(async (tx) => {
    // Without this, parallel requests would each read the same count and
    // together exceed the limits, or each create a link for the same person.
    await tx.execute(sql`select pg_advisory_xact_lock(${EMAIL_SLOT_LOCK})`);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

    const open = await tx
      .select()
      .from(invitations)
      .where(
        and(
          eq(invitations.tenantId, tenantId),
          eq(invitations.kind, target.kind),
          target.kind === "candidate" ? eq(invitations.jobId, target.jobId) : isNull(invitations.jobId),
          inArray(invitations.email, emails),
          eq(invitations.status, "pending"),
          gt(invitations.expiresAt, now)
        )
      )
      .orderBy(desc(invitations.createdAt));

    // The role is read when the link is used, so a corrected role must reach
    // every open link, including ones already emailed.
    if (target.kind === "teammate" && open.length > 0) {
      await tx
        .update(invitations)
        .set({ inviteRole: target.inviteRole })
        .where(inArray(invitations.id, open.map((i) => i.id)));
    }

    const isDone = (i: Invitation) => {
      // The email names the role, so a changed role needs a new email.
      if (target.kind === "teammate" && i.inviteRole !== target.inviteRole) return false;
      const recent =
        !!i.emailAttemptedAt && now.getTime() - i.emailAttemptedAt.getTime() < RECENT_MS;
      if (i.emailStatus === "sending") return recent;
      return i.emailStatus === "sent" && (!resend || recent);
    };

    const existing = new Map<string, Invitation>();
    for (const invite of open) {
      const current = existing.get(invite.email);
      if (!current || (!isDone(current) && isDone(invite))) existing.set(invite.email, invite);
    }
    const untouched = [...existing.values()].filter(isDone);
    const retryIds = [...existing.values()].filter((i) => !isDone(i)).map((i) => i.id);
    const newEmails = emails.filter((email) => !existing.has(email));

    const pending: Invitation[] = [];
    if (retryIds.length > 0) {
      pending.push(
        ...(await tx
          .update(invitations)
          .set({ expiresAt })
          .where(inArray(invitations.id, retryIds))
          .returning())
      );
    }
    if (newEmails.length > 0) {
      pending.push(
        ...(await tx
          .insert(invitations)
          .values(newEmails.map((email) => ({ tenantId, ...target, email, token: uuidv4(), invitedBy, expiresAt })))
          .returning())
      );
    }

    // UTC, the same boundary Resend uses for its own daily quota.
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [used] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        company: sql<number>`(count(*) filter (where ${emailSends.tenantId} = ${tenantId}))::int`,
      })
      .from(emailSends)
      .where(gte(emailSends.createdAt, dayStart));

    const limits = dailyLimits();
    const companyLeft = Math.max(0, limits.perCompany - used.company);
    const totalLeft = Math.max(0, limits.total - used.total);
    const free = Math.min(companyLeft, totalLeft);
    const limitError =
      companyLeft <= totalLeft
        ? `Your company's daily limit of ${limits.perCompany} emails is reached`
        : "The platform's daily email limit is reached. Try again tomorrow";

    const needSlot = pending.filter((i) => willSend(i.email));
    const granted = new Set(needSlot.slice(0, free).map((i) => i.id));
    const denied = new Set(needSlot.slice(free).map((i) => i.id));

    const claim = { emailStatus: "sending", emailError: null, emailAttemptedAt: now };
    const deny = { emailStatus: "failed", emailError: limitError };
    const slots = new Map<string, string>();
    if (granted.size > 0) {
      await tx.update(invitations).set(claim).where(inArray(invitations.id, [...granted]));
      const rows = await tx
        .insert(emailSends)
        .values([...granted].map(() => ({ tenantId, createdAt: now })))
        .returning({ id: emailSends.id });
      [...granted].forEach((inviteId, i) => slots.set(inviteId, rows[i].id));
    }
    if (denied.size > 0) {
      await tx.update(invitations).set(deny).where(inArray(invitations.id, [...denied]));
    }

    return {
      slots,
      untouched,
      claimed: pending
        .filter((i) => !denied.has(i.id))
        .map((i) => (granted.has(i.id) ? { ...i, ...claim } : i)),
      overLimit: pending.filter((i) => denied.has(i.id)).map((i) => ({ ...i, ...deny })),
    };
  });
}

/** `slots` maps invitation id to the email_sends row claimed for it. */
async function deliver(
  invites: Invitation[],
  slots: Map<string, string>,
  { content, log }: InviteArgs
): Promise<Invitation[]> {
  if (invites.length === 0) return [];

  let results: SendResult[];
  try {
    results = await sendEmails(
      invites.map((invite) => ({ to: invite.email, ...content(invite, inviteUrl(invite.token)) })),
      log
    );
  } catch (err) {
    log.error(err, "invitation emails failed");
    results = invites.map(() => ({ status: "unknown", detail: String(err) }));
  }

  const updated = invites.map((invite, i) => {
    const result = results[i];
    return {
      ...invite,
      emailStatus: result.status,
      emailError:
        result.status === "failed"
          ? ERRORS[result.reason]
          : result.status === "unknown"
            ? ERRORS.unknown
            : null,
    };
  });
  // Give back slots for emails that definitely did not go out. An unconfirmed
  // one may have, so it keeps its slot.
  const unused = invites
    .filter((_, i) => results[i].status === "failed" || results[i].status === "skipped")
    .flatMap((invite) => slots.get(invite.id) ?? []);
  try {
    if (unused.length > 0) await db.delete(emailSends).where(inArray(emailSends.id, unused));
    await Promise.all(
      updated.map(({ id, emailStatus, emailError }) =>
        db.update(invitations).set({ emailStatus, emailError }).where(eq(invitations.id, id))
      )
    );
  } catch (err) {
    log.error(err, "could not record invitation email status");
  }
  return updated;
}
