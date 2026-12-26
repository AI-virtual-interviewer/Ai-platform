import type { EmailMessage, EmailProvider, SendResult } from "./types.js";

const BATCH_URL = "https://api.resend.com/emails/batch";
const MAX_BATCH = 100;
const TIMEOUT_MS = 15_000;

export function createResendProvider(config: { apiKey: string; from: string }): EmailProvider {
  async function sendBatch(messages: EmailMessage[]): Promise<SendResult[]> {
    const failAll = (reason: "rejected" | "limit" | "unavailable", detail: string): SendResult[] =>
      messages.map(() => ({ status: "failed", reason, detail }));

    let res: Response;
    let body: string;
    try {
      res = await fetch(BATCH_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          messages.map((m) => ({
            from: config.from,
            to: [m.to],
            subject: m.subject,
            html: m.html,
            text: m.text,
          }))
        ),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await res.text();
    } catch (err) {
      return failAll("unavailable", String(err));
    }

    if (res.ok) return messages.map(() => ({ status: "sent" }));

    const detail = `HTTP ${res.status}: ${body.slice(0, 500)}`;
    if (res.status === 429) return failAll("limit", detail);

    if (res.status === 400 || res.status === 422) {
      if (messages.length === 1) return failAll("rejected", detail);
      // Validation is all-or-nothing, so one bad address fails the whole batch
      // and nothing was sent. Retry singly so the good addresses still get mail.
      const results: SendResult[] = [];
      for (const message of messages) results.push(...(await sendBatch([message])));
      return results;
    }

    return failAll("unavailable", detail);
  }

  return {
    async send(messages) {
      const results: SendResult[] = [];
      for (let i = 0; i < messages.length; i += MAX_BATCH) {
        results.push(...(await sendBatch(messages.slice(i, i + MAX_BATCH))));
      }
      return results;
    },
  };
}
