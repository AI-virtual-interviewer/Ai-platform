export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * - rejected:    the provider refused this message (for example a bad address)
 * - limit:       sending quota or rate limit reached
 * - unavailable: provider unreachable, timed out, or misconfigured
 */
export type EmailFailure = "rejected" | "limit" | "unavailable";

export type SendResult =
  | { status: "sent" }
  // Deliberately not sent: log mode, or a reserved test address.
  | { status: "skipped" }
  // It may or may not have gone out, for example a timeout after the request was made.
  | { status: "unknown"; detail: string }
  // `detail` is the provider's raw message: for logs only, never for API clients.
  | { status: "failed"; reason: EmailFailure; detail: string };

export interface EmailProvider {
  /** Resolves to one result per message, in order. Must not reject. */
  send(messages: EmailMessage[]): Promise<SendResult[]>;
}
