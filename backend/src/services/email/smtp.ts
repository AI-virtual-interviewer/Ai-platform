import nodemailer from "nodemailer";
import type { EmailProvider, SendResult } from "./types.js";

const CONCURRENCY = 5;

export function createSmtpProvider(config: {
  from: string;
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
}): EmailProvider {
  const transport = nodemailer.createTransport({
    pool: true,
    maxConnections: CONCURRENCY,
    host: config.host,
    port: config.port,
    secure: config.secure,
    // With a login, refuse to continue if the server will not upgrade to TLS:
    // otherwise the password would cross the network in the clear.
    requireTLS: !config.secure && !!config.auth,
    auth: config.auth,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  return {
    async send(messages) {
      const results: SendResult[] = [];
      for (let i = 0; i < messages.length; i += CONCURRENCY) {
        const chunk = await Promise.all(
          messages.slice(i, i + CONCURRENCY).map(async (m): Promise<SendResult> => {
            try {
              await transport.sendMail({ from: config.from, ...m });
              return { status: "sent" };
            } catch (err) {
              // EENVELOPE / EMESSAGE: the server answered and refused this message.
              const code = (err as { code?: string }).code;
              const rejected = code === "EENVELOPE" || code === "EMESSAGE";
              return {
                status: "failed",
                reason: rejected ? "rejected" : "unavailable",
                detail: String(err),
              };
            }
          })
        );
        results.push(...chunk);

        // If the server is down, stop: 50 invites would otherwise wait out
        // ten rounds of connection timeouts inside one HTTP request.
        const down = chunk.find((r) => r.status === "failed" && r.reason === "unavailable");
        if (down) {
          while (results.length < messages.length) results.push(down);
        }
        if (results.length === messages.length) break;
      }
      return results;
    },
  };
}
