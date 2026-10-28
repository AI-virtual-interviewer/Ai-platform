import { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import {
  jobPostings,
  interviewTemplates,
  interviewSessions,
  invitations,
  users,
  evaluations,
} from "../db/schema.js";
import { eq, and, count, desc } from "drizzle-orm";
import { authGuard, requireRole } from "../middleware/auth.js";
import { createInterviewSession } from "../services/session.service.js";
import { v4 as uuidv4 } from "uuid";

const createJobSchema = z.object({
  title: z.string().min(1),
  templateId: z.string().uuid(),
  publicUrlSlug: z.string().min(3).regex(/^[a-z0-9-]+$/),
});

const uuidParam = z.string().uuid();

const updateJobSchema = z.object({
  title: z.string().min(1).optional(),
  templateId: z.string().uuid().optional(),
  isActive: z.boolean().optional(),
});

export default async function jobRoutes(app: FastifyInstance) {
  // Create job posting
  app.post(
    "/api/v1/jobs",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const body = createJobSchema.parse(request.body);

      const [job] = await db
        .insert(jobPostings)
        .values({
          tenantId: request.user.tenantId!,
          templateId: body.templateId,
          title: body.title,
          publicUrlSlug: body.publicUrlSlug,
        })
        .returning();

      return { job };
    }
  );

  // List jobs
  app.get(
    "/api/v1/jobs",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request) => {
      const jobs = await db
        .select()
        .from(jobPostings)
        .where(eq(jobPostings.tenantId, request.user.tenantId!));

      return { jobs };
    }
  );

  // Job detail with counts
  app.get(
    "/api/v1/jobs/:id",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!uuidParam.safeParse(id).success) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const [row] = await db
        .select({
          job: jobPostings,
          template: {
            id: interviewTemplates.id,
            title: interviewTemplates.title,
            roleType: interviewTemplates.roleType,
            difficulty: interviewTemplates.difficulty,
            durationMinutes: interviewTemplates.durationMinutes,
          },
        })
        .from(jobPostings)
        .innerJoin(interviewTemplates, eq(jobPostings.templateId, interviewTemplates.id))
        .where(and(eq(jobPostings.id, id), eq(jobPostings.tenantId, request.user.tenantId!)))
        .limit(1);

      if (!row) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const [{ value: invitedCount }] = await db
        .select({ value: count() })
        .from(invitations)
        .where(eq(invitations.jobId, id));

      const [{ value: completedCount }] = await db
        .select({ value: count() })
        .from(interviewSessions)
        .where(and(eq(interviewSessions.jobId, id), eq(interviewSessions.status, "completed")));

      return { ...row, counts: { invited: invitedCount, completed: completedCount } };
    }
  );

  // Update job
  app.patch(
    "/api/v1/jobs/:id",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!uuidParam.safeParse(id).success) {
        return reply.status(404).send({ error: "Job not found" });
      }
      const body = updateJobSchema.parse(request.body);

      const [job] = await db
        .update(jobPostings)
        .set(body)
        .where(and(eq(jobPostings.id, id), eq(jobPostings.tenantId, request.user.tenantId!)))
        .returning();

      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }

      return { job };
    }
  );

  // Candidate pipeline for a job
  app.get(
    "/api/v1/jobs/:id/candidates",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!uuidParam.safeParse(id).success) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const [job] = await db
        .select({ id: jobPostings.id })
        .from(jobPostings)
        .where(and(eq(jobPostings.id, id), eq(jobPostings.tenantId, request.user.tenantId!)))
        .limit(1);

      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }

      const candidates = await db
        .select({
          session: {
            id: interviewSessions.id,
            status: interviewSessions.status,
            decision: interviewSessions.decision,
            decisionNotes: interviewSessions.decisionNotes,
            decidedAt: interviewSessions.decidedAt,
            createdAt: interviewSessions.createdAt,
            endedAt: interviewSessions.endedAt,
          },
          candidate: {
            id: users.id,
            fullName: users.fullName,
            email: users.email,
          },
          evaluation: {
            overallScore: evaluations.overallScore,
            recommendation: evaluations.recommendation,
          },
        })
        .from(interviewSessions)
        .innerJoin(users, eq(interviewSessions.candidateId, users.id))
        .leftJoin(evaluations, eq(evaluations.sessionId, interviewSessions.id))
        .where(eq(interviewSessions.jobId, id))
        .orderBy(desc(interviewSessions.createdAt));

      return { candidates };
    }
  );

  // Public job page (no auth)
  app.get("/api/v1/jobs/:slug/public", async (request, reply) => {
    const { slug } = request.params as { slug: string };

    const [job] = await db
      .select({
        job: jobPostings,
        template: {
          title: interviewTemplates.title,
          roleType: interviewTemplates.roleType,
          difficulty: interviewTemplates.difficulty,
          durationMinutes: interviewTemplates.durationMinutes,
        },
      })
      .from(jobPostings)
      .innerJoin(interviewTemplates, eq(jobPostings.templateId, interviewTemplates.id))
      .where(and(eq(jobPostings.publicUrlSlug, slug), eq(jobPostings.isActive, true)))
      .limit(1);

    if (!job) {
      return reply.status(404).send({ error: "Job not found" });
    }

    return job;
  });

  // Apply to job (candidate)
  app.post("/api/v1/jobs/:slug/apply", { preHandler: authGuard }, async (request, reply) => {
    const { slug } = request.params as { slug: string };

    const [job] = await db
      .select()
      .from(jobPostings)
      .where(and(eq(jobPostings.publicUrlSlug, slug), eq(jobPostings.isActive, true)))
      .limit(1);

    if (!job) {
      return reply.status(404).send({ error: "Job not found or inactive" });
    }

    const inviteToken = uuidv4();
    const result = await createInterviewSession({
      templateId: job.templateId,
      candidateId: request.user.id,
      jobId: job.id,
      inviteToken,
    });

    if ("error" in result) {
      return reply.status(404).send({ error: result.error });
    }

    return { session: result.session, inviteToken };
  });
}
