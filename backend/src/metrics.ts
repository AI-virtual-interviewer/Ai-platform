import { FastifyInstance } from "fastify";
import { Registry, Counter, Gauge, Histogram, collectDefaultMetrics } from "prom-client";

export const register = new Registry();

// Collect Node.js default metrics (CPU, memory, event loop, GC)
collectDefaultMetrics({ register });

// ─── Custom Metrics ─────────────────────────────────

export const httpRequestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register],
});

export const activeInterviewSessions = new Gauge({
  name: "interview_active_sessions",
  help: "Number of currently active interview sessions",
  registers: [register],
});

export const interviewSessionsTotal = new Counter({
  name: "interview_sessions_total",
  help: "Total interview sessions by status",
  labelNames: ["status"],
  registers: [register],
});

export const transcriptEntriesTotal = new Counter({
  name: "transcript_entries_total",
  help: "Total transcript entries received",
  labelNames: ["speaker"],
  registers: [register],
});

export const evaluationsTotal = new Counter({
  name: "evaluations_total",
  help: "Total evaluations completed",
  labelNames: ["recommendation"],
  registers: [register],
});

export const livekitWebhooksTotal = new Counter({
  name: "livekit_webhooks_total",
  help: "Total LiveKit webhook events received",
  labelNames: ["event"],
  registers: [register],
});

export const emailsTotal = new Counter({
  name: "emails_total",
  help: "Total emails by outcome (sent = accepted by the provider)",
  labelNames: ["status"],
  registers: [register],
});

// ─── Register Metrics Endpoint & Hooks ──────────────

export async function registerMetrics(app: FastifyInstance) {
  // Expose /metrics endpoint for Prometheus
  app.get("/metrics", async (_request, reply) => {
    reply.header("Content-Type", register.contentType);
    return register.metrics();
  });

  // Track request duration for all routes
  app.addHook("onRequest", async (request) => {
    (request as any)._metricsStart = process.hrtime.bigint();
  });

  app.addHook("onResponse", async (request, reply) => {
    const start = (request as any)._metricsStart;
    if (!start) return;

    const durationNs = Number(process.hrtime.bigint() - start);
    const durationSec = durationNs / 1e9;

    // Use route schema URL for grouping (avoids high cardinality from path params)
    const route = request.routeOptions?.url || request.url;

    httpRequestDuration.observe(
      {
        method: request.method,
        route,
        status_code: reply.statusCode.toString(),
      },
      durationSec
    );
  });
}
