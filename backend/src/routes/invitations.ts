import { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { invitations, jobPostings, interviewTemplates, tenants, users } from "../db/schema.js";
import { eq, and, desc } from "drizzle-orm";
import { authGuard, requireRole } from "../middleware/auth.js";
import { createInterviewSession } from "../services/session.service.js";
import { inviteByEmail, type Invitation } from "../services/invitation.service.js";
import { candidateInviteEmail, hasLink, teamInviteEmail } from "../services/email/templates.js";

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

async function loadInviteJob(jobId: string, tenantId: string) {
  const [job] = await db
    .select({
      title: jobPostings.title,
      isActive: jobPostings.isActive,
      companyName: tenants.name,
      durationMinutes: interviewTemplates.durationMinutes,
    })
    .from(jobPostings)
    .innerJoin(tenants, eq(jobPostings.tenantId, tenants.id))
    .innerJoin(interviewTemplates, eq(jobPostings.templateId, interviewTemplates.id))
    .where(and(eq(jobPostings.id, jobId), eq(jobPostings.tenantId, tenantId)))
    .limit(1);
  return job;
}
type InviteJob = NonNullable<Awaited<ReturnType<typeof loadInviteJob>>>;

/** Why candidates cannot be invited to this job right now, if they cannot. */
function inviteBlocker(job: InviteJob): { status: number; error: string } | null {
  // The accept route turns candidates away from a paused job.
  if (!job.isActive) {
    return { status: 409, error: "This job is paused. Activate it before inviting candidates." };
  }
  if (hasLink(job.title) || hasLink(job.companyName)) {
    return { status: 400, error: LINK_ERROR };
  }
  return null;
}

const LINK_ERROR = "Names used in invitation emails cannot contain a web link";

const candidateContent = (job: InviteJob) => (invite: Invitation, url: string) =>
  candidateInviteEmail({
    companyName: job.companyName,
    jobTitle: job.title,
    durationMinutes: job.durationMinutes,
    expiresAt: invite.expiresAt,
    url,
  });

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

      const job = await loadInviteJob(jobId, request.user.tenantId!);
      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }
      const blocker = inviteBlocker(job);
      if (blocker) return reply.status(blocker.status).send({ error: blocker.error });

      return inviteByEmail({
        tenantId: request.user.tenantId!,
        invitedBy: request.user.id,
        emails: body.emails,
        target: { kind: "candidate", jobId },
        content: candidateContent(job),
        log: request.log,
      });
    }
  );

  // Email a pending candidate invitation again, renewing its expiry
  app.post(
    "/api/v1/jobs/:jobId/invitations/:invitationId/resend",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const { jobId, invitationId } = request.params as { jobId: string; invitationId: string };
      if (!uuidParam.safeParse(jobId).success || !uuidParam.safeParse(invitationId).success) {
        return reply.status(404).send({ error: "Invitation not found" });
      }

      const job = await loadInviteJob(jobId, request.user.tenantId!);
      const [invite] = await db
        .select()
        .from(invitations)
        .where(and(eq(invitations.id, invitationId), eq(invitations.jobId, jobId)))
        .limit(1);
      if (!job || !invite) {
        return reply.status(404).send({ error: "Invitation not found" });
      }
      if (invite.status !== "pending") {
        return reply.status(409).send({ error: `This invitation is already ${invite.status}` });
      }
      const blocker = inviteBlocker(job);
      if (blocker) return reply.status(blocker.status).send({ error: blocker.error });

      const result = await inviteByEmail({
        tenantId: request.user.tenantId!,
        invitedBy: request.user.id,
        emails: [invite.email],
        target: { kind: "candidate", jobId },
        resend: true,
        content: candidateContent(job),
        log: request.log,
      });
      return {
        invitation: result.invitations[0],
        recentlyEmailed: result.alreadyInvited.length > 0,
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
      if (hasLink(inviter.companyName) || hasLink(inviter.fullName)) {
        return reply.status(400).send({ error: LINK_ERROR });
      }

      const result = await inviteByEmail({
        tenantId: request.user.tenantId!,
        invitedBy: request.user.id,
        emails: [email],
        target: { kind: "teammate", inviteRole: body.role },
        // One address typed on purpose: inviting again is how to re-send.
        resend: true,
        content: (invite, url) =>
          teamInviteEmail({
            companyName: inviter.companyName,
            inviterName: inviter.fullName,
            role: body.role,
            expiresAt: invite.expiresAt,
            url,
          }),
        log: request.log,
      });
      return {
        invitation: result.invitations[0],
        recentlyEmailed: result.alreadyInvited.length > 0,
      };
    }
  );
}
