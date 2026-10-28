import { FastifyInstance } from "fastify";
import { WebhookReceiver } from "livekit-server-sdk";
import { db } from "../db/index.js";
import { interviewSessions } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { livekitWebhooksTotal } from "../metrics.js";

export default async function webhookRoutes(app: FastifyInstance) {
  if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET) {
    app.log.warn("LIVEKIT_API_KEY or LIVEKIT_API_SECRET not set — webhook verification will fail");
  }

  const receiver = new WebhookReceiver(
    process.env.LIVEKIT_API_KEY || "devkey",
    process.env.LIVEKIT_API_SECRET || "secret"
  );

  // LiveKit posts webhooks as `application/webhook+json`. Fastify only parses
  // application/json and text/plain out of the box (anything else is a 415),
  // and WebhookReceiver needs the raw string to verify the signature.
  app.addContentTypeParser(
    "application/webhook+json",
    { parseAs: "string" },
    (_req, body, done) => done(null, body)
  );

  app.post("/api/v1/webhooks/livekit", async (request, reply) => {
    const body = request.body as string;
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      return reply.status(401).send({ error: "Missing authorization" });
    }

    try {
      const event = await receiver.receive(body, authHeader);
      livekitWebhooksTotal.inc({ event: event.event || "unknown" });

      switch (event.event) {
        case "room_started":
          app.log.info(`Room started: ${event.room?.name}`);
          break;

        case "room_finished":
          if (event.room?.name) {
            await db
              .update(interviewSessions)
              .set({ status: "completed", endedAt: new Date() })
              .where(eq(interviewSessions.livekitRoomName, event.room.name));
          }
          break;

        case "participant_joined":
          app.log.info(
            `Participant joined: ${event.participant?.identity} in ${event.room?.name}`
          );
          break;

        case "egress_ended":
          if (event.egressInfo?.roomName && event.egressInfo?.fileResults?.[0]?.filename) {
            const filename = event.egressInfo.fileResults[0].filename;
            await db
              .update(interviewSessions)
              .set({
                recordingUrl: filename,
                recordingStatus: "ready",
              })
              .where(eq(interviewSessions.livekitRoomName, event.egressInfo.roomName));
          }
          break;
      }

      return { ok: true };
    } catch (err) {
      app.log.error("Webhook verification failed");
      return reply.status(400).send({ error: "Invalid webhook" });
    }
  });
}
