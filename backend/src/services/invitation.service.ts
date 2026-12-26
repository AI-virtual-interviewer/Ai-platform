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
/** Give up rather than hold a database connection behind a stuck transaction. */
const LOCK_TIMEOUT = "5s";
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
  /** Email again even if an email was already sent, unless that was moments ago. */
  resend?: boolean;
  /** Act on this pending invitation only, renewing it even if it has lapsed. */
  invitationId?: string;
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
 * With `invitationId`, the result is empty if that one is no longer pending.
 */
export async function inviteByEmail(
  args: InviteArgs
): Promise<{ invitations: Invitation[]; alreadyInvited: string[] }> {
  const emails = [...new Set(args.emails.map((e) => e.toLowerCase()))];
  const { untouched, claimed, overLimit, slots } = await oneAtATime(() => saveAndClaim(args, emails));
  if (overLimit.length > 0) {
    args.log.warn({ tenantId: args.tenantId, count: overLimit.length }, "daily email limit reached");
  }

  const delivered = await deliver(claimed, slots, args);
  const byEmail = new Map([...untouched, ...overLimit, ...delivered].map((i) => [i.email, i]));
  return {
    invitations: emails.flatMap((email) => byEmail.get(email) ?? []),
    alreadyInvited: untouched.map((i) => i.email),
  };
}

/**
 * Queues claims inside this process, so a burst of invites waits in memory and
 * uses one database connection instead of filling the pool with lock waiters.
 * The advisory lock still covers other API instances.
 */
let lastClaim: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = lastClaim.then(task);
  lastClaim = run.catch(() => {});
  return run;
}

/** One transaction: find or create the rows, and claim daily-limit slots for them. */
async function saveAndClaim(
  { tenantId, invitedBy, target, resend, invitationId }: InviteArgs,
  emails: string[]
) {
  return db.transaction(async (tx) => {
    // Without this, parallel requests would each read the same count and
    // together exceed the limits, or each create a link for the same person.
    await tx.execute(sql`select set_config('lock_timeout', ${LOCK_TIMEOUT}, true)`);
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
          invitationId ? eq(invitations.id, invitationId) : gt(invitations.expiresAt, now)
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
      for (const invite of open) invite.inviteRole = target.inviteRole;
    }

    const isDone = (i: Invitation) => {
      const recent =
        !!i.emailAttemptedAt && now.getTime() - i.emailAttemptedAt.getTime() < RECENT_MS;
      // "unknown" may have been delivered, so it waits like the others.
      if (recent && ["sending", "sent", "unknown"].includes(i.emailStatus ?? "")) return true;
      return !resend && i.emailSentAt !== null;
    };

    const existing = new Map<string, Invitation>();
    for (const invite of open) {
      const current = existing.get(invite.email);
      if (!current || (!isDone(current) && isDone(invite))) existing.set(invite.email, invite);
    }
    const untouched = [...existing.values()].filter(isDone);
    const retryIds = [...existing.values()].filter((i) => !isDone(i)).map((i) => i.id);
    const newEmails = invitationId ? [] : emails.filter((email) => !existing.has(email));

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
    // One that was emailed before stays "sent"; only this response says no.
    const neverSent = pending.filter((i) => denied.has(i.id) && !i.emailSentAt).map((i) => i.id);
    if (neverSent.length > 0) {
      await tx.update(invitations).set(deny).where(inArray(invitations.id, neverSent));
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

  const now = new Date();
  const outcomes = invites.map((invite, i) => {
    const result = results[i];
    const emailError =
      result.status === "failed"
        ? ERRORS[result.reason]
        : result.status === "unknown"
          ? ERRORS.unknown
          : null;
    return {
      ...invite,
      emailStatus: result.status as string,
      emailError,
      emailSentAt: result.status === "sent" ? now : invite.emailSentAt,
    };
  });

  // Give back slots for emails that never reached the provider. A refused
  // address keeps its slot, or endless bad addresses could be tried for free;
  // an unconfirmed email keeps it because it may have gone out.
  const unused = invites
    .filter((_, i) => {
      const result = results[i];
      return result.status === "skipped" || (result.status === "failed" && result.reason !== "rejected");
    })
    .flatMap((invite) => slots.get(invite.id) ?? []);

  // One update per distinct outcome, not per invitation.
  type Group = { set: Partial<Invitation>; ids: string[] };
  const groups = new Map<string, Group>();
  for (const { id, emailStatus, emailError, emailSentAt } of outcomes) {
    // As above: a failed resend does not erase an earlier success.
    const set =
      emailStatus === "sent"
        ? { emailStatus, emailError, emailSentAt }
        : emailSentAt
          ? { emailStatus: "sent", emailError: null }
          : { emailStatus, emailError };
    const key = JSON.stringify(set);
    const group: Group = groups.get(key) ?? { set, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }

  try {
    await db.transaction(async (tx) => {
      if (unused.length > 0) await tx.delete(emailSends).where(inArray(emailSends.id, unused));
      for (const { set, ids } of groups.values()) {
        await tx.update(invitations).set(set).where(inArray(invitations.id, ids));
      }
    });
  } catch (err) {
    log.error(err, "could not record invitation email status");
  }
  return outcomes;
}
