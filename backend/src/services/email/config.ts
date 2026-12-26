export type EmailConfig = {
  appUrl: string;
  dailyLimits: { perCompany: number; total: number };
} & (
  | { provider: "log" }
  | { provider: "resend"; from: string; apiKey: string }
  | {
      provider: "smtp";
      from: string;
      host: string;
      port: number;
      secure: boolean;
      auth?: { user: string; pass: string };
    }
);

/**
 * Reads the email settings, throwing on anything missing or malformed.
 * server.ts calls this at boot so a bad config stops the deploy rather than
 * surfacing as invitations that silently never arrive.
 */
export function loadEmailConfig(env: NodeJS.ProcessEnv = process.env): EmailConfig {
  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} must be set when EMAIL_PROVIDER=${provider}`);
    return value;
  };

  const provider = env.EMAIL_PROVIDER?.trim() || "log";

  // Not CORS_ORIGIN: that is an allowlist, this is the one base used in links.
  const parseAppUrl = (value: string): string => {
    if (!/^https?:\/\//.test(value) || !URL.canParse(value)) {
      throw new Error("APP_URL must be a full URL, for example https://app.example.com");
    }
    return value.replace(/\/+$/, "");
  };

  // Checked here because providers report a malformed sender the same way as a
  // malformed recipient, which would blame every candidate's address.
  const parseFrom = (value: string): string => {
    const address = "[^\\s<>@,;\"]+@[^\\s<>@,;\"]+\\.[^\\s<>@,;\".]+";
    if (!new RegExp(`^(?:${address}|(?:"[^"<>]*"|[^"<>@,;]*)\\s*<${address}>)$`).test(value)) {
      throw new Error("MAIL_FROM must look like no-reply@example.com or Name <no-reply@example.com>");
    }
    return value;
  };

  const positiveInt = (name: string, fallback: string): number => {
    const value = Number(env[name]?.trim() || fallback);
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`${name} must be a whole number of 1 or more`);
    }
    return value;
  };
  // Anyone can register as an employer, and can register again once a company's
  // limit is used up, so mail from our domain is also capped overall. The total
  // stays just under the 100 a day of Resend's free plan.
  const dailyLimits = {
    perCompany: positiveInt("EMAIL_DAILY_LIMIT_PER_COMPANY", "50"),
    total: positiveInt("EMAIL_DAILY_LIMIT_TOTAL", "90"),
  };

  switch (provider) {
    case "log":
      return {
        provider,
        dailyLimits,
        appUrl: parseAppUrl(env.APP_URL?.trim() || "http://localhost:3000"),
      };

    case "resend":
      return {
        provider,
        dailyLimits,
        appUrl: parseAppUrl(required("APP_URL")),
        from: parseFrom(required("MAIL_FROM")),
        apiKey: required("RESEND_API_KEY"),
      };

    case "smtp": {
      const port = Number(env.SMTP_PORT?.trim() || "587");
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("SMTP_PORT must be a port number");
      }
      const secure = env.SMTP_SECURE?.trim();
      if (secure && secure !== "true" && secure !== "false") {
        throw new Error("SMTP_SECURE must be true or false");
      }
      const user = env.SMTP_USER?.trim();
      return {
        provider,
        dailyLimits,
        appUrl: parseAppUrl(required("APP_URL")),
        from: parseFrom(required("MAIL_FROM")),
        host: required("SMTP_HOST"),
        port,
        // These ports are TLS from the first byte; 587 and 25 upgrade with STARTTLS.
        secure: secure ? secure === "true" : port === 465 || port === 2465,
        // Optional: local mail catchers such as Mailpit accept mail without a login.
        auth: user ? { user, pass: required("SMTP_PASS") } : undefined,
      };
    }

    default:
      throw new Error(`EMAIL_PROVIDER must be log, resend or smtp (got "${provider}")`);
  }
}
