import type { FastifyBaseLogger } from "fastify";
import { and, desc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "../db/index.js";
import { invitations } from "../db/schema.js";
import { dailyLimits, inviteUrl, sendEmails, willSend, type SendResult } from "./email/index.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Longer than any send can take; an older "sending" row was abandoned by a crash. */
const SENDING_STALE_MS = 5 * 60 * 1000;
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
  content: (invite: Invitation, url: string) => { subject: string; html: string; text: string };
  log: FastifyBaseLogger;
}

/**
 * Saves invitations and emails them. An address with an open invitation keeps
 * its link: it is mailed again only if the last attempt did not go through.
 *
 * Once the rows are saved this never throws. The links work regardless, so a
 * mail problem is reported per invitation rather than failing the request.
 */
export async function inviteByEmail(
  args: InviteArgs
): Promise<{ invitations: Invitation[]; alreadyInvited: string[] }> {
  const emails = [...new Set(args.emails.map((e) => e.toLowerCase()))];
  const { untouched, claimed, overLimit } = await saveAndClaim(args, emails);
  if (overLimit.length > 0) {
    args.log.warn({ tenantId: args.tenantId, count: overLimit.length }, "daily email limit reached");
  }

  const delivered = await deliver(claimed, args);
  const byEmail = new Map([...untouched, ...overLimit, ...delivered].map((i) => [i.email, i]));
  return {
    invitations: emails.map((email) => byEmail.get(email)!),
    alreadyInvited: untouched.map((i) => i.email),
  };
}

/** One transaction: find or create the rows, and claim daily-limit slots for them. */
async function saveAndClaim({ tenantId, invitedBy, target }: InviteArgs, emails: string[]) {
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

    const isDone = (i: Invitation) =>
      i.emailStatus === "sent" ||
      (i.emailStatus === "sending" &&
        !!i.emailSentAt &&
        now.getTime() - i.emailSentAt.getTime() < SENDING_STALE_MS);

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
          .set({ expiresAt, ...(target.kind === "teammate" && { inviteRole: target.inviteRole }) })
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
        company: sql<number>`(count(*) filter (where ${invitations.tenantId} = ${tenantId}))::int`,
      })
      .from(invitations)
      .where(gte(invitations.emailSentAt, dayStart));

    const limits = dailyLimits();
    const companyLeft = Math.max(0, limits.perCompany - used.company);
    const totalLeft = Math.max(0, limits.total - used.total);
    const slots = Math.min(companyLeft, totalLeft);
    const limitError =
      companyLeft <= totalLeft
        ? `Your company's daily limit of ${limits.perCompany} emails is reached`
        : "The platform's daily email limit is reached. Try again tomorrow";

    const needSlot = pending.filter((i) => willSend(i.email));
    const granted = new Set(needSlot.slice(0, slots).map((i) => i.id));
    const denied = new Set(needSlot.slice(slots).map((i) => i.id));

    const claim = { emailStatus: "sending", emailError: null, emailSentAt: now };
    const deny = { emailStatus: "failed", emailError: limitError, emailSentAt: null };
    if (granted.size > 0) {
      await tx.update(invitations).set(claim).where(inArray(invitations.id, [...granted]));
    }
    if (denied.size > 0) {
      await tx.update(invitations).set(deny).where(inArray(invitations.id, [...denied]));
    }

    return {
      untouched,
      claimed: pending
        .filter((i) => !denied.has(i.id))
        .map((i) => (granted.has(i.id) ? { ...i, ...claim } : i)),
      overLimit: pending.filter((i) => denied.has(i.id)).map((i) => ({ ...i, ...deny })),
    };
  });
}

async function deliver(invites: Invitation[], { content, log }: InviteArgs): Promise<Invitation[]> {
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
      // An unconfirmed email may have gone out, so it keeps its slot.
      emailSentAt: result.status === "sent" || result.status === "unknown" ? new Date() : null,
    };
  });
  try {
    await Promise.all(
      updated.map(({ id, emailStatus, emailError, emailSentAt }) =>
        db.update(invitations).set({ emailStatus, emailError, emailSentAt }).where(eq(invitations.id, id))
      )
    );
  } catch (err) {
    log.error(err, "could not record invitation email status");
  }
  return updated;
}
