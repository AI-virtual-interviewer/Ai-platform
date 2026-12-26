import type { FastifyBaseLogger } from "fastify";
import { emailsTotal } from "../../metrics.js";
import { loadEmailConfig, type EmailConfig } from "./config.js";
import { createResendProvider } from "./resend.js";
import { createSmtpProvider } from "./smtp.js";
import type { EmailMessage, EmailProvider, SendResult } from "./types.js";

export type { EmailMessage, SendResult } from "./types.js";

// Built on first use, so importing this module never needs email config.
let cached: { config: EmailConfig; provider: EmailProvider | null } | null = null;

function getEmail() {
  if (!cached) {
    const config = loadEmailConfig();
    const provider =
      config.provider === "resend"
        ? createResendProvider(config)
        : config.provider === "smtp"
          ? createSmtpProvider(config)
          : null;
    cached = { config, provider };
  }
  return cached;
}

export function inviteUrl(token: string): string {
  return `${getEmail().config.appUrl}/invite/${token}`;
}

/** Domains reserved for tests and docs (RFC 2606). Mailing them only earns bounces. */
export function isReservedAddress(email: string): boolean {
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  return /(^|\.)(test|invalid|example|localhost|example\.(com|net|org))$/.test(domain);
}

export function dailyLimits(): EmailConfig["dailyLimits"] {
  return getEmail().config.dailyLimits;
}

/** False when sendEmails() would skip this address without contacting a provider. */
export function willSend(email: string): boolean {
  return getEmail().provider !== null && !isReservedAddress(email);
}

/** Providers often repeat the address in their errors; keep it out of the logs. */
export function maskAddresses(text: string): string {
  return text.replace(/([^\s<>"'(),:;])[^\s<>"'(),:;]*@(?=[^\s@]+)/g, "$1***@");
}

/**
 * Sends each message and returns one result per message, in order. Failures
 * are returned and logged, never thrown: the caller's rows already exist.
 */
export async function sendEmails(
  messages: EmailMessage[],
  log: FastifyBaseLogger
): Promise<SendResult[]> {
  const { provider } = getEmail();
  const results: SendResult[] = messages.map(() => ({ status: "skipped" }));

  if (provider) {
    const deliverable = messages
      .map((message, index) => ({ message, index }))
      .filter(({ message }) => willSend(message.to));
    if (deliverable.length > 0) {
      const sent = await provider.send(deliverable.map((d) => d.message));
      deliverable.forEach(({ index }, i) => {
        results[index] = sent[i];
      });
    }
  } else if (process.env.NODE_ENV !== "production") {
    // The body holds a live invite link, so it is only logged in development.
    for (const m of messages) {
      log.info({ to: m.to, subject: m.subject, text: m.text }, "email not sent (EMAIL_PROVIDER=log)");
    }
  }

  const counts = { sent: 0, skipped: 0, failed: 0, unknown: 0 };
  const failures = new Set<string>();
  for (const result of results) {
    counts[result.status]++;
    emailsTotal.inc({ status: result.status });
    if (result.status === "failed") failures.add(`${result.reason}: ${result.detail}`);
    if (result.status === "unknown") failures.add(`unknown: ${result.detail}`);
  }
  if (failures.size > 0) log.error({ ...counts, failures: [...failures].map(maskAddresses) }, "some emails failed or are unconfirmed");
  else log.info(counts, "emails processed");

  return results;
}
