import { FastifyBaseLogger, FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { invitations, jobPostings, interviewTemplates, tenants, users } from "../db/schema.js";
import { eq, and, desc, gte, inArray, sql } from "drizzle-orm";
import { authGuard, requireRole } from "../middleware/auth.js";
import { createInterviewSession } from "../services/session.service.js";
import {
  dailyLimitPerCompany,
  inviteUrl,
  sendEmails,
  willSend,
  type SendResult,
} from "../services/email/index.js";
import { candidateInviteEmail, teamInviteEmail } from "../services/email/templates.js";
import { v4 as uuidv4 } from "uuid";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const uuidParam = z.string().uuid();

const createJobInvitesSchema = z.object({
  emails: z.array(z.string().email()).min(1).max(50),
});

const createTeamInviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["employer_admin", "employer_viewer"]),
});

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  const visible = local.slice(0, 1);
  return `${visible}${"*".repeat(Math.max(local.length - 1, 2))}@${domain}`;
}

function isExpired(invite: { expiresAt: Date | null }): boolean {
  return !!invite.expiresAt && invite.expiresAt.getTime() < Date.now();
}

type Invitation = typeof invitations.$inferSelect;

// What the recruiter sees. The provider's own message stays in the logs.
const EMAIL_ERRORS: Record<Extract<SendResult, { status: "failed" }>["reason"], string> = {
  rejected: "The email provider rejected this address",
  limit: "Email sending limit reached",
  unavailable: "The email service is unavailable",
};

/**
 * Claims daily-limit slots for these invitations and returns the ids that got
 * one. The tenant row lock makes parallel requests take turns; without it each
 * would read the same count and together they could exceed the limit.
 */
async function reserveDailyLimit(tenantId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  return db.transaction(async (tx) => {
    await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).for("update");

    const now = new Date();
    // UTC, the same boundary Resend uses for its own daily quota.
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [{ used }] = await tx
      .select({ used: sql<number>`count(*)::int` })
      .from(invitations)
      .where(and(eq(invitations.tenantId, tenantId), gte(invitations.emailSentAt, dayStart)));

    const granted = ids.slice(0, Math.max(0, dailyLimitPerCompany() - used));
    if (granted.length > 0) {
      await tx
        .update(invitations)
        .set({ emailStatus: "sending", emailSentAt: now })
        .where(inArray(invitations.id, granted));
    }
    return new Set(granted);
  });
}

/**
 * Emails invitations that are already saved and records each outcome. Never
 * throws: the invite links work regardless, so a mail problem must not turn
 * into a failed request that the recruiter retries and duplicates.
 */
async function emailInvitations(
  invites: Invitation[],
  content: (invite: Invitation, url: string) => { subject: string; html: string; text: string },
  log: FastifyBaseLogger
): Promise<Invitation[]> {
  try {
    const needSlot = invites.filter((invite) => willSend(invite.email));
    const granted = await reserveDailyLimit(
      invites[0].tenantId,
      needSlot.map((invite) => invite.id)
    );
    const overLimit = new Set(needSlot.filter((i) => !granted.has(i.id)).map((i) => i.id));
    if (overLimit.size > 0) {
      log.warn({ tenantId: invites[0].tenantId, count: overLimit.size }, "company daily email limit reached");
    }

    const toSend = invites.filter((invite) => !overLimit.has(invite.id));
    const results = await sendEmails(
      toSend.map((invite) => ({
        to: invite.email,
        ...content(invite, inviteUrl(invite.token)),
      })),
      log
    );
    const resultById = new Map(toSend.map((invite, i) => [invite.id, results[i]]));

    const updated = invites.map((invite) => {
      const result = resultById.get(invite.id);
      if (!result) {
        return {
          ...invite,
          emailStatus: "failed",
          emailError: `Your company's daily limit of ${dailyLimitPerCompany()} emails is reached`,
          emailSentAt: null,
        };
      }
      return {
        ...invite,
        emailStatus: result.status,
        emailError: result.status === "failed" ? EMAIL_ERRORS[result.reason] : null,
        emailSentAt: result.status === "sent" ? new Date() : null,
      };
    });
    await Promise.all(
      updated.map(({ id, emailStatus, emailError, emailSentAt }) =>
        db
          .update(invitations)
          .set({ emailStatus, emailError, emailSentAt })
          .where(eq(invitations.id, id))
      )
    ).catch((err) => log.error(err, "could not record invitation email status"));
    return updated;
  } catch (err) {
    log.error(err, "invitation emails failed");
    return invites;
  }
}

export default async function invitationRoutes(app: FastifyInstance) {
  // Bulk-invite candidates to a job
  app.post(
    "/api/v1/jobs/:jobId/invitations",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const { jobId } = request.params as { jobId: string };
      if (!uuidParam.safeParse(jobId).success) {
        return reply.status(404).send({ error: "Job not found" });
      }
      const body = createJobInvitesSchema.parse(request.body);

      const [job] = await db
        .select({
          title: jobPostings.title,
          companyName: tenants.name,
          durationMinutes: interviewTemplates.durationMinutes,
        })
        .from(jobPostings)
        .innerJoin(tenants, eq(jobPostings.tenantId, tenants.id))
        .innerJoin(interviewTemplates, eq(jobPostings.templateId, interviewTemplates.id))
        .where(and(eq(jobPostings.id, jobId), eq(jobPostings.tenantId, request.user.tenantId!)))
        .limit(1);

      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const emails = [...new Set(body.emails.map((e) => e.toLowerCase()))];
      const created = await db
        .insert(invitations)
        .values(
          emails.map((email) => ({
            tenantId: request.user.tenantId!,
            jobId,
            email,
            token: uuidv4(),
            kind: "candidate",
            invitedBy: request.user.id,
            expiresAt: new Date(Date.now() + INVITE_TTL_MS),
          }))
        )
        .returning();

      return {
        invitations: await emailInvitations(
          created,
          (invite, url) =>
            candidateInviteEmail({
              companyName: job.companyName,
              jobTitle: job.title,
              durationMinutes: job.durationMinutes,
              expiresAt: invite.expiresAt,
              url,
            }),
          request.log
        ),
      };
    }
  );

  // List a job's invitations
  app.get(
    "/api/v1/jobs/:jobId/invitations",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request, reply) => {
      const { jobId } = request.params as { jobId: string };
      if (!uuidParam.safeParse(jobId).success) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const [job] = await db
        .select({ id: jobPostings.id })
        .from(jobPostings)
        .where(and(eq(jobPostings.id, jobId), eq(jobPostings.tenantId, request.user.tenantId!)))
        .limit(1);

      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.jobId, jobId))
        .orderBy(desc(invitations.createdAt));

      return { invitations: rows };
    }
  );

  // Public invite landing data (no auth)
  app.get("/api/v1/invitations/:token/public", async (request, reply) => {
    const { token } = request.params as { token: string };

    const [invite] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.token, token))
      .limit(1);

    if (!invite) {
      return reply.status(404).send({ error: "Invitation not found" });
    }

    const expired = invite.status === "expired" || isExpired(invite);
    if (expired && invite.status === "pending") {
      await db.update(invitations).set({ status: "expired" }).where(eq(invitations.id, invite.id));
    }

    let job: { title: string } | null = null;
    let template: { title: string; durationMinutes: number } | null = null;
    if (invite.jobId) {
      const [row] = await db
        .select({
          jobTitle: jobPostings.title,
          templateTitle: interviewTemplates.title,
          durationMinutes: interviewTemplates.durationMinutes,
        })
        .from(jobPostings)
        .innerJoin(interviewTemplates, eq(jobPostings.templateId, interviewTemplates.id))
        .where(eq(jobPostings.id, invite.jobId))
        .limit(1);
      if (row) {
        job = { title: row.jobTitle };
        template = { title: row.templateTitle, durationMinutes: row.durationMinutes };
      }
    }

    return {
      kind: invite.kind,
      email: maskEmail(invite.email),
      status: expired ? "expired" : invite.status,
      job,
      template,
    };
  });

  // Accept a candidate invitation (logged-in, email must match)
  app.post(
    "/api/v1/invitations/:token/accept",
    { preHandler: authGuard },
    async (request, reply) => {
      const { token } = request.params as { token: string };

      const [invite] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.token, token))
        .limit(1);

      if (!invite || invite.kind !== "candidate" || !invite.jobId) {
        return reply.status(404).send({ error: "Invitation not found" });
      }
      if (invite.status === "accepted") {
        // Same candidate revisiting their link can continue to their session
        if (invite.email === request.user.email.toLowerCase() && invite.sessionId) {
          return reply.status(409).send({ error: "Invitation already used", sessionId: invite.sessionId });
        }
        return reply.status(409).send({ error: "Invitation already used" });
      }
      if (invite.status === "expired" || isExpired(invite)) {
        await db.update(invitations).set({ status: "expired" }).where(eq(invitations.id, invite.id));
        return reply.status(410).send({ error: "Invitation has expired" });
      }
      if (invite.email !== request.user.email.toLowerCase()) {
        return reply
          .status(400)
          .send({ error: `This invitation was sent to ${maskEmail(invite.email)}. Sign in with that address.` });
      }

      const [job] = await db
        .select()
        .from(jobPostings)
        .where(and(eq(jobPostings.id, invite.jobId), eq(jobPostings.isActive, true)))
        .limit(1);

      if (!job) {
        return reply.status(404).send({ error: "This job is no longer active" });
      }

      // Single-use: claim the invite before creating the session so two
      // parallel accepts cannot both win.
      const claimed = await db
        .update(invitations)
        .set({ status: "accepted" })
        .where(and(eq(invitations.id, invite.id), eq(invitations.status, "pending")))
        .returning({ id: invitations.id });

      if (claimed.length === 0) {
        return reply.status(409).send({ error: "Invitation already used" });
      }

      // Any failure after the claim must release it, or a transient LiveKit
      // outage would permanently burn the candidate's single-use link.
      const releaseClaim = () =>
        db.update(invitations).set({ status: "pending" }).where(eq(invitations.id, invite.id));

      let result: Awaited<ReturnType<typeof createInterviewSession>>;
      try {
        result = await createInterviewSession({
          templateId: job.templateId,
          candidateId: request.user.id,
          jobId: job.id,
        });
      } catch (err) {
        await releaseClaim();
        request.log.error(err, "invite accept: session provisioning failed");
        return reply
          .status(503)
          .send({ error: "Could not set up the interview room. Please try again in a moment." });
      }

      if ("error" in result) {
        await releaseClaim();
        return reply.status(404).send({ error: result.error });
      }

      await db
        .update(invitations)
        .set({ sessionId: result.session.id })
        .where(eq(invitations.id, invite.id));

      return { session: result.session };
    }
  );

  // List tenant members
  app.get(
    "/api/v1/team",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request) => {
      const members = await db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.tenantId, request.user.tenantId!));

      return { members };
    }
  );

  // Invite a teammate (admin or viewer)
  app.post(
    "/api/v1/team/invitations",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const body = createTeamInviteSchema.parse(request.body);
      const email = body.email.toLowerCase();

      const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing) {
        // Teammate invites are only redeemable at registration, so an invite
        // for an existing account would be a dead end — block it up front.
        return reply.status(409).send({
          error:
            existing.tenantId === request.user.tenantId
              ? "Already a member of this team"
              : "An account with this email already exists. Teammate invites currently require a new account.",
        });
      }

      const [inviter] = await db
        .select({ fullName: users.fullName, companyName: tenants.name })
        .from(users)
        .innerJoin(tenants, eq(users.tenantId, tenants.id))
        .where(eq(users.id, request.user.id))
        .limit(1);
      if (!inviter) {
        return reply.status(403).send({ error: "You are no longer a member of this team" });
      }

      const created = await db
        .insert(invitations)
        .values({
          tenantId: request.user.tenantId!,
          email,
          token: uuidv4(),
          kind: "teammate",
          inviteRole: body.role,
          invitedBy: request.user.id,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        })
        .returning();

      const [invitation] = await emailInvitations(
        created,
        (invite, url) =>
          teamInviteEmail({
            companyName: inviter.companyName,
            inviterName: inviter.fullName,
            role: body.role,
            expiresAt: invite.expiresAt,
            url,
          }),
        request.log
      );
      return { invitation };
    }
  );
}
