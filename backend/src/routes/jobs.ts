import { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { jobPostings, interviewTemplates, interviewSessions } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { authGuard, requireRole } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const createJobSchema = z.object({
  title: z.string().min(1),
  templateId: z.string().uuid(),
  publicUrlSlug: z.string().min(3).regex(/^[a-z0-9-]+$/),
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
    const sessionId = uuidv4();
    const roomName = `interview_${sessionId}`;

    const [session] = await db
      .insert(interviewSessions)
      .values({
        id: sessionId,
        templateId: job.templateId,
        candidateId: request.user.id,
        livekitRoomName: roomName,
        status: "scheduled",
        inviteToken,
      })
      .returning();

    return { session, inviteToken };
  });
}
