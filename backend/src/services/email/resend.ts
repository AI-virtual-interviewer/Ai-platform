import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { EmailMessage, EmailProvider, SendResult } from "./types.js";

const BATCH_URL = "https://api.resend.com/emails/batch";
const MAX_BATCH = 100;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;

// Failures from before the request left this machine, so nothing was sent.
const NOT_CONNECTED = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);

export function createResendProvider(config: {
  apiKey: string;
  from: string;
  /** Overall time allowed for one send() call. */
  deadlineMs?: number;
  /** Gap between requests; Resend allows 10 per second. */
  paceMs?: number;
}): EmailProvider {
  const { deadlineMs = 25_000, paceMs = 150 } = config;

  type Outcome = SendResult | { status: "invalid"; detail: string };

  /** One batch request. "invalid" means Resend refused the content and sent nothing. */
  async function post(messages: EmailMessage[], deadline: number): Promise<Outcome> {
    // The same key on every attempt: if an earlier one did get through, Resend
    // recognises the repeat instead of mailing everyone twice.
    const idempotencyKey = randomUUID();
    const body = JSON.stringify(
      messages.map((m) => ({
        from: config.from,
        to: [m.to],
        subject: m.subject,
        html: m.html,
        text: m.text,
      }))
    );
    // Once any attempt may have been accepted, a later failure cannot undo that.
    let maybeSent = false;
    let last: SendResult = { status: "failed", reason: "unavailable", detail: "out of time" };

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      let waitMs = paceMs;
      try {
        const res = await fetch(BATCH_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body,
          signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remaining)),
        });
        if (res.ok) {
          await res.body?.cancel();
          return { status: "sent" };
        }

        const text = (await res.text()).slice(0, 500);
        const detail = `HTTP ${res.status}: ${text}`;
        if (res.status === 400 || res.status === 422) return { status: "invalid", detail };
        if (res.status === 429) {
          last = { status: "failed", reason: "limit", detail };
          if (text.includes("quota")) break;
          waitMs = Math.max(paceMs, Number(res.headers.get("retry-after") || 1) * 1000);
        } else if (res.status === 409 || res.status >= 500) {
          maybeSent = true;
          last = { status: "unknown", detail };
        } else {
          last = { status: "failed", reason: "unavailable", detail };
          break;
        }
      } catch (err) {
        const code = (err as { cause?: { code?: string } }).cause?.code;
        const detail = code ? `${err} (${code})` : String(err);
        if (code && NOT_CONNECTED.has(code)) {
          last = { status: "failed", reason: "unavailable", detail };
        } else {
          maybeSent = true;
          last = { status: "unknown", detail };
        }
      }
      if (attempt === MAX_ATTEMPTS || Date.now() + waitMs >= deadline) break;
      await sleep(waitMs);
    }
    return maybeSent && last.status === "failed" ? { status: "unknown", detail: last.detail } : last;
  }

  return {
    async send(messages) {
      const deadline = Date.now() + deadlineMs;
      const results = new Array<SendResult>(messages.length);

      // Ranges still to send. One bad address makes Resend refuse a whole
      // batch, so a refused range is split in half until the bad address is
      // alone: about 12 requests for one in 50, rather than 50.
      const queue: [number, number][] = [];
      for (let i = 0; i < messages.length; i += MAX_BATCH) {
        queue.push([i, Math.min(i + MAX_BATCH, messages.length)]);
      }

      // Set when the provider is down or out of quota: more requests cannot help.
      let stopped: SendResult | null = null;
      for (let first = true; queue.length > 0; first = false) {
        const [start, end] = queue.shift()!;
        if (stopped) {
          results.fill(stopped, start, end);
          continue;
        }
        if (!first) await sleep(paceMs);

        const outcome = await post(messages.slice(start, end), deadline);
        if (outcome.status === "invalid") {
          if (end - start === 1) {
            results[start] = { status: "failed", reason: "rejected", detail: outcome.detail };
          } else {
            const middle = Math.ceil((start + end) / 2);
            queue.unshift([start, middle], [middle, end]);
          }
          continue;
        }
        results.fill(outcome, start, end);
        if (outcome.status === "failed") stopped = outcome;
        // This range may have gone out, but the ones after it are never tried.
        if (outcome.status === "unknown") {
          stopped = { status: "failed", reason: "unavailable", detail: outcome.detail };
        }
      }
      return results;
    },
  };
}
