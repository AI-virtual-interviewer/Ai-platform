import { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { interviewTemplates } from "../db/schema.js";
import { eq, or, and, isNull } from "drizzle-orm";
import { authGuard, requireRole } from "../middleware/auth.js";

const createTemplateSchema = z.object({
  title: z.string().min(1),
  roleType: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  durationMinutes: z.number().min(5).max(120).default(30),
  systemPrompt: z.string().optional(),
  questions: z.array(z.object({
    question: z.string(),
    category: z.string().optional(),
    difficulty: z.string().optional(),
  })).default([]),
  scoringCriteria: z.record(z.number()).optional(),
  isPublic: z.boolean().default(false),
});

export default async function templateRoutes(app: FastifyInstance) {
  // List templates
  app.get("/api/v1/templates", async (request) => {
    let user: any = null;
    try {
      await request.jwtVerify();
      user = request.user;
    } catch {}

    let templates;
    if (user?.tenantId) {
      templates = await db
        .select()
        .from(interviewTemplates)
        .where(
          or(
            eq(interviewTemplates.tenantId, user.tenantId),
            eq(interviewTemplates.isPublic, true)
          )
        );
    } else {
      templates = await db
        .select()
        .from(interviewTemplates)
        .where(eq(interviewTemplates.isPublic, true));
    }

    return { templates };
  });

  // Get single template — only public or own tenant's templates
  app.get("/api/v1/templates/:id", async (request, reply) => {
    const { id } = request.params as { id: string };

    let user: any = null;
    try {
      await request.jwtVerify();
      user = request.user;
    } catch {}

    const [template] = await db
      .select()
      .from(interviewTemplates)
      .where(eq(interviewTemplates.id, id))
      .limit(1);

    if (!template) {
      return reply.status(404).send({ error: "Template not found" });
    }

    // Only allow access to public templates or own tenant's templates
    if (!template.isPublic && (!user?.tenantId || template.tenantId !== user.tenantId)) {
      return reply.status(404).send({ error: "Template not found" });
    }

    return { template };
  });

  // Create template (employer only)
  app.post(
    "/api/v1/templates",
    { preHandler: requireRole("employer_admin") },
    async (request) => {
      const body = createTemplateSchema.parse(request.body);

      const [template] = await db
        .insert(interviewTemplates)
        .values({
          tenantId: request.user.tenantId,
          title: body.title,
          roleType: body.roleType,
          difficulty: body.difficulty,
          durationMinutes: body.durationMinutes,
          systemPrompt: body.systemPrompt,
          questions: body.questions,
          scoringCriteria: body.scoringCriteria || {},
          isPublic: body.isPublic,
        })
        .returning();

      return { template };
    }
  );

  // Update template
  app.patch(
    "/api/v1/templates/:id",
    { preHandler: requireRole("employer_admin") },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = createTemplateSchema.partial().parse(request.body);

      const [template] = await db
        .update(interviewTemplates)
        .set(body)
        .where(
          and(
            eq(interviewTemplates.id, id),
            eq(interviewTemplates.tenantId, request.user.tenantId!)
          )
        )
        .returning();

      if (!template) {
        return reply.status(404).send({ error: "Template not found" });
      }

      return { template };
    }
  );
}
