import { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/index.js";
import { interviewSessions, interviewTemplates, transcriptEntries, evaluations } from "../db/schema.js";
import { eq, and, desc } from "drizzle-orm";
import { authGuard, internalApiGuard } from "../middleware/auth.js";
import { createRoom, generateToken, deleteRoom } from "../services/livekit.service.js";
import { getSignedUrl } from "../services/storage.service.js";
import { v4 as uuidv4 } from "uuid";
import {
  activeInterviewSessions,
  interviewSessionsTotal,
  transcriptEntriesTotal,
  evaluationsTotal,
} from "../metrics.js";

const createSessionSchema = z.object({
  templateId: z.string().uuid(),
  language: z.string().min(2).max(5).default("en"),
});

export default async function sessionRoutes(app: FastifyInstance) {
  // Create session
  app.post("/api/v1/sessions", { preHandler: authGuard }, async (request, reply) => {
    const { templateId, language } = createSessionSchema.parse(request.body);

    const [template] = await db
      .select()
      .from(interviewTemplates)
      .where(eq(interviewTemplates.id, templateId))
      .limit(1);

    if (!template) {
      return reply.status(404).send({ error: "Template not found" });
    }

    const sessionId = uuidv4();
    const roomName = `interview_${sessionId}`;

    const metadata = JSON.stringify({
      templateId: template.id,
      questions: template.questions,
      systemPrompt: template.systemPrompt,
      scoringCriteria: template.scoringCriteria,
      durationMinutes: template.durationMinutes,
      language,
    });

    await createRoom(roomName, metadata);

    const [session] = await db
      .insert(interviewSessions)
      .values({
        id: sessionId,
        templateId,
        candidateId: request.user.id,
        livekitRoomName: roomName,
        status: "scheduled",
      })
      .returning();

    const token = await generateToken(roomName, request.user.id, request.user.email);

    interviewSessionsTotal.inc({ status: "scheduled" });
    return { session, livekitToken: token };
  });

  // List sessions
  app.get("/api/v1/sessions", { preHandler: authGuard }, async (request) => {
    const sessions = await db
      .select()
      .from(interviewSessions)
      .where(eq(interviewSessions.candidateId, request.user.id))
      .orderBy(desc(interviewSessions.createdAt));

    return { sessions };
  });

  // Get session detail — ownership check added
  app.get("/api/v1/sessions/:id", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select()
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    const [evaluation] = await db
      .select()
      .from(evaluations)
      .where(eq(evaluations.sessionId, id))
      .limit(1);

    const [template] = await db
      .select()
      .from(interviewTemplates)
      .where(eq(interviewTemplates.id, session.templateId))
      .limit(1);

    return { session, evaluation: evaluation || null, template: template || null };
  });

  // Join session — ownership check added
  app.post("/api/v1/sessions/:id/join", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select()
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    if (session.status === "completed" || session.status === "cancelled") {
      return reply.status(400).send({ error: "Session already ended" });
    }

    // Update status to in_progress
    await db
      .update(interviewSessions)
      .set({ status: "in_progress", startedAt: new Date() })
      .where(eq(interviewSessions.id, id));

    activeInterviewSessions.inc();

    const token = await generateToken(
      session.livekitRoomName,
      request.user.id,
      request.user.email
    );

    return { livekitToken: token, roomName: session.livekitRoomName };
  });

  // End session — ownership check added
  app.post("/api/v1/sessions/:id/end", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .update(interviewSessions)
      .set({ status: "completed", endedAt: new Date() })
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .returning();

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    activeInterviewSessions.dec();
    interviewSessionsTotal.inc({ status: "completed" });

    // Close the LiveKit room so the agent's finally block triggers evaluation
    try {
      await deleteRoom(session.livekitRoomName);
    } catch (e) {
      console.error("Failed to delete LiveKit room:", e);
    }

    return { session };
  });

  // Get transcript — ownership check added
  app.get("/api/v1/sessions/:id/transcript", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select({ id: interviewSessions.id })
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    const entries = await db
      .select()
      .from(transcriptEntries)
      .where(eq(transcriptEntries.sessionId, id))
      .orderBy(transcriptEntries.timestampMs);

    return { transcript: entries };
  });

  // Get evaluation — ownership check added
  app.get("/api/v1/sessions/:id/evaluation", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select({ id: interviewSessions.id })
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    const [evaluation] = await db
      .select()
      .from(evaluations)
      .where(eq(evaluations.sessionId, id))
      .limit(1);

    if (!evaluation) {
      return reply.status(404).send({ error: "Evaluation not ready yet" });
    }

    return { evaluation };
  });

  // Get recording URL — ownership check added
  app.get("/api/v1/sessions/:id/recording", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select()
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session?.recordingUrl) {
      return reply.status(404).send({ error: "Recording not available" });
    }

    const url = await getSignedUrl(session.recordingUrl);
    return { url };
  });

  // Delete session (with transcript + evaluation via cascade)
  app.delete("/api/v1/sessions/:id", { preHandler: authGuard }, async (request, reply) => {
    const { id } = request.params as { id: string };

    const [session] = await db
      .select()
      .from(interviewSessions)
      .where(
        and(
          eq(interviewSessions.id, id),
          eq(interviewSessions.candidateId, request.user.id)
        )
      )
      .limit(1);

    if (!session) {
      return reply.status(404).send({ error: "Session not found" });
    }

    if (session.status === "in_progress") {
      return reply.status(400).send({ error: "Cannot delete an in-progress interview" });
    }

    await db.delete(interviewSessions).where(eq(interviewSessions.id, id));

    return { ok: true };
  });

  // Internal: AI agent posts transcript entries — API key auth added
  app.post("/api/v1/internal/transcripts", { preHandler: internalApiGuard }, async (request) => {
    const schema = z.object({
      sessionId: z.string().uuid(),
      entries: z.array(
        z.object({
          speaker: z.enum(["candidate", "ai"]),
          content: z.string(),
          timestampMs: z.number(),
          confidence: z.number().optional(),
        })
      ),
    });

    const body = schema.parse(request.body);

    await db.insert(transcriptEntries).values(
      body.entries.map((e) => ({
        sessionId: body.sessionId,
        speaker: e.speaker,
        content: e.content,
        timestampMs: e.timestampMs,
        confidence: e.confidence ?? null,
      }))
    );

    body.entries.forEach((e) => transcriptEntriesTotal.inc({ speaker: e.speaker }));

    return { ok: true };
  });

  // Internal: AI agent posts evaluation — API key auth added
  app.post("/api/v1/internal/evaluations", { preHandler: internalApiGuard }, async (request) => {
    const schema = z.object({
      sessionId: z.string().uuid(),
      overallScore: z.number().min(0).max(100),
      technicalScore: z.number().min(0).max(100),
      communicationScore: z.number().min(0).max(100),
      confidenceScore: z.number().min(0).max(100),
      problemSolvingScore: z.number().min(0).max(100),
      scoresDetail: z.union([z.record(z.unknown()), z.array(z.unknown())]).optional(),
      summary: z.string(),
      recommendation: z.enum(["strong_yes", "yes", "maybe", "no", "strong_no"]),
    });

    const body = schema.parse(request.body);

    const [evaluation] = await db
      .insert(evaluations)
      .values({
        sessionId: body.sessionId,
        overallScore: body.overallScore,
        technicalScore: body.technicalScore,
        communicationScore: body.communicationScore,
        confidenceScore: body.confidenceScore,
        problemSolvingScore: body.problemSolvingScore,
        scoresDetail: body.scoresDetail || {},
        summary: body.summary,
        recommendation: body.recommendation,
      })
      .returning();

    // Mark session completed
    await db
      .update(interviewSessions)
      .set({ status: "completed", endedAt: new Date() })
      .where(eq(interviewSessions.id, body.sessionId));

    evaluationsTotal.inc({ recommendation: body.recommendation });

    return { evaluation };
  });
}
