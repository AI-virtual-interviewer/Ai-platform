import nodemailer from "nodemailer";
import type { EmailProvider, SendResult } from "./types.js";

const CONCURRENCY = 5;
/** No new messages are started after this long, so an invite request cannot hang. */
const DEADLINE_MS = 25_000;

type SmtpError = {
  code?: string;
  command?: string;
  responseCode?: number;
  syscall?: string;
  timeoutType?: string;
};

export function classifySmtpError(err: unknown): SendResult {
  const { code, command, responseCode, syscall, timeoutType } = err as SmtpError;
  const detail = String(err);

  // Only a permanent refusal of the recipient is the address's fault. A refused
  // sender (MAIL FROM) is our configuration; 4xx is temporary.
  if (code === "EENVELOPE" && command !== "MAIL FROM" && !(responseCode && responseCode < 500)) {
    return { status: "failed", reason: "rejected", detail };
  }

  const neverConnected =
    syscall === "connect" || timeoutType === "CONNECT_TIMEOUT" || timeoutType === "GREETING_TIMEOUT";
  const connectionLost = code === "ECONNECTION" || code === "ESOCKET" || code === "ETIMEDOUT";
  // Lost part-way: the server may already have accepted the message.
  if (connectionLost && !neverConnected) return { status: "unknown", detail };

  return { status: "failed", reason: "unavailable", detail };
}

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
      const deadline = Date.now() + DEADLINE_MS;
      // Connect, negotiate TLS and log in first. nodemailer reports a connection
      // lost here the same way as one lost mid-message; once this has passed, a
      // lost connection really does mean the message may have gone out.
      try {
        await transport.verify();
      } catch (err) {
        const detail = String(err);
        return messages.map(() => ({ status: "failed", reason: "unavailable", detail }));
      }
      const results: SendResult[] = [];
      for (let i = 0; i < messages.length; i += CONCURRENCY) {
        const chunk = await Promise.all(
          messages.slice(i, i + CONCURRENCY).map(async (m): Promise<SendResult> => {
            try {
              await transport.sendMail({ from: config.from, ...m });
              return { status: "sent" };
            } catch (err) {
              return classifySmtpError(err);
            }
          })
        );
        results.push(...chunk);

        // Stop only if the whole chunk failed to get through, which means the
        // server is down. A single dropped connection is not a reason to give up.
        const down = chunk.every(
          (r) => r.status === "unknown" || (r.status === "failed" && r.reason === "unavailable")
        );
        if (down || Date.now() >= deadline) {
          const detail = down ? "stopped: the server is not accepting mail" : "stopped: out of time";
          while (results.length < messages.length) {
            results.push({ status: "failed", reason: "unavailable", detail });
          }
          break;
        }
      }
      return results;
    },
  };
}
