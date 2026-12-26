import { config } from "dotenv";
config({ path: "../.env" });
import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import helmet from "@fastify/helmet";
import authRoutes from "./routes/auth.js";
import sessionRoutes from "./routes/sessions.js";
import templateRoutes from "./routes/templates.js";
import evaluationRoutes from "./routes/evaluations.js";
import jobRoutes from "./routes/jobs.js";
import invitationRoutes from "./routes/invitations.js";
import webhookRoutes from "./routes/webhooks.js";
import { registerMetrics } from "./metrics.js";
import { loadEmailConfig } from "./services/email/config.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "change-this-to-a-random-64-char-string") {
  console.error("FATAL: JWT_SECRET must be set to a secure random value");
  process.exit(1);
}

if (!process.env.INTERNAL_API_KEY) {
  console.error("FATAL: INTERNAL_API_KEY must be set for internal service auth");
  process.exit(1);
}

try {
  loadEmailConfig();
} catch (err) {
  console.error(`FATAL: ${(err as Error).message}`);
  process.exit(1);
}

const app = Fastify({
  logger: true,
  // Behind Caddy / Vercel: take the client IP from X-Forwarded-For so the
  // rate limiter and audit log see real clients instead of the proxy.
  trustProxy: true,
});

// Security headers
await app.register(helmet, {
  contentSecurityPolicy: false, // Let frontend handle CSP
});

// Rate limiting
await app.register(rateLimit, {
  max: 100,
  timeWindow: "1 minute",
});

// CORS
await app.register(cors, {
  origin: process.env.CORS_ORIGIN || "http://localhost:3000",
  credentials: true,
});

await app.register(jwt, {
  secret: process.env.JWT_SECRET,
});

await app.register(cookie);

// Audit logging for sensitive data access
app.addHook("onResponse", async (request, reply) => {
  const sensitivePatterns = ["/api/v1/sessions/", "/api/v1/evaluations", "/api/v1/auth/"];
  const isSensitive = sensitivePatterns.some((p) => request.url.startsWith(p));
  if (isSensitive) {
    app.log.info({
      audit: true,
      method: request.method,
      url: request.url,
      userId: (request as any).user?.id || "anonymous",
      statusCode: reply.statusCode,
      ip: request.ip,
      timestamp: new Date().toISOString(),
    });
  }
});

// Health check
app.get("/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));

// Prometheus metrics
await registerMetrics(app);

// Routes
await app.register(authRoutes);
await app.register(sessionRoutes);
await app.register(templateRoutes);
await app.register(evaluationRoutes);
await app.register(jobRoutes);
await app.register(invitationRoutes);
await app.register(webhookRoutes);

// Start
const port = parseInt(process.env.PORT || "4000");
const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
try {
  await app.listen({ port, host });
  console.log(`Backend API running on http://${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
