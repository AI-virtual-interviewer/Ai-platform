import { FastifyInstance } from "fastify";
import { db } from "../db/index.js";
import { evaluations, interviewSessions, jobPostings, users } from "../db/schema.js";
import { eq, inArray, and } from "drizzle-orm";
import { requireRole } from "../middleware/auth.js";

/**
 * Both routes scope by the session's JOB tenant, not its template tenant.
 *
 * Scoping by template was wrong twice over. Templates may be shared
 * (`is_public`), in which case `tenant_id` is NULL and `tenant_id = $1` matches
 * nothing -- so an employer running jobs off any stock template saw an
 * empty list forever. And a shared template says nothing about who owns the
 * interview; the job does, and `job_postings.tenant_id` is NOT NULL.
 *
 * This is the same rule `canAccessSession()` applies on every other
 * employer-facing read, so the inner join on job_postings is also what drops
 * self-serve practice sessions (jobId null) that belong to no employer.
 */
export default async function evaluationRoutes(app: FastifyInstance) {
  // List evaluations (employer dashboard) — scoped to the caller's tenant
  app.get(
    "/api/v1/evaluations",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request) => {
      const tenantId = request.user.tenantId;
      if (!tenantId) {
        return { evaluations: [] };
      }

      const results = await db
        .select({
          evaluation: evaluations,
          session: interviewSessions,
          candidateEmail: users.email,
          candidateName: users.fullName,
        })
        .from(evaluations)
        .innerJoin(interviewSessions, eq(evaluations.sessionId, interviewSessions.id))
        .innerJoin(jobPostings, eq(interviewSessions.jobId, jobPostings.id))
        .innerJoin(users, eq(interviewSessions.candidateId, users.id))
        .where(eq(jobPostings.tenantId, tenantId));

      return { evaluations: results };
    }
  );

  // Compare candidates — tenant-filtered with input validation
  app.get(
    "/api/v1/evaluations/compare",
    { preHandler: requireRole("employer_admin", "employer_viewer") },
    async (request, reply) => {
      const { sessionIds } = request.query as { sessionIds: string };
      if (!sessionIds) {
        return { comparisons: [] };
      }

      const ids = sessionIds.split(",").slice(0, 20); // Limit to 20

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!ids.every((id) => uuidRegex.test(id))) {
        return reply.status(400).send({ error: "Invalid session ID format" });
      }

      const tenantId = request.user.tenantId;
      if (!tenantId) {
        return { comparisons: [] };
      }

      const results = await db
        .select({
          evaluation: evaluations,
          candidateEmail: users.email,
          candidateName: users.fullName,
        })
        .from(evaluations)
        .innerJoin(interviewSessions, eq(evaluations.sessionId, interviewSessions.id))
        .innerJoin(jobPostings, eq(interviewSessions.jobId, jobPostings.id))
        .innerJoin(users, eq(interviewSessions.candidateId, users.id))
        .where(
          and(
            inArray(evaluations.sessionId, ids),
            eq(jobPostings.tenantId, tenantId)
          )
        );

      return { comparisons: results };
    }
  );
}
