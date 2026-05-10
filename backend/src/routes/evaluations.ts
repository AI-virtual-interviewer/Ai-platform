import { FastifyInstance } from "fastify";
import { db } from "../db/index.js";
import { evaluations, interviewSessions, interviewTemplates, users } from "../db/schema.js";
import { eq, inArray, and } from "drizzle-orm";
import { requireRole } from "../middleware/auth.js";

export default async function evaluationRoutes(app: FastifyInstance) {
  // List evaluations (employer dashboard) — tenant-filtered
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
        .innerJoin(interviewTemplates, eq(interviewSessions.templateId, interviewTemplates.id))
        .innerJoin(users, eq(interviewSessions.candidateId, users.id))
        .where(eq(interviewTemplates.tenantId, tenantId));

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
        .innerJoin(interviewTemplates, eq(interviewSessions.templateId, interviewTemplates.id))
        .innerJoin(users, eq(interviewSessions.candidateId, users.id))
        .where(
          and(
            inArray(evaluations.sessionId, ids),
            eq(interviewTemplates.tenantId, tenantId)
          )
        );

      return { comparisons: results };
    }
  );
}
