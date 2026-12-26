export type EmailConfig = { appUrl: string; dailyLimitPerCompany: number } & (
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

  // Anyone can register as an employer, so this caps how much mail one company
  // can send from our domain.
  const dailyLimitPerCompany = Number(env.EMAIL_DAILY_LIMIT_PER_COMPANY?.trim() || "50");
  if (!Number.isInteger(dailyLimitPerCompany) || dailyLimitPerCompany < 1) {
    throw new Error("EMAIL_DAILY_LIMIT_PER_COMPANY must be a whole number of 1 or more");
  }

  switch (provider) {
    case "log":
      return {
        provider,
        dailyLimitPerCompany,
        appUrl: parseAppUrl(env.APP_URL?.trim() || "http://localhost:3000"),
      };

    case "resend":
      return {
        provider,
        dailyLimitPerCompany,
        appUrl: parseAppUrl(required("APP_URL")),
        from: required("MAIL_FROM"),
        apiKey: required("RESEND_API_KEY"),
      };

    case "smtp": {
      const port = Number(env.SMTP_PORT?.trim() || "587");
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("SMTP_PORT must be a port number");
      }
      const user = env.SMTP_USER?.trim();
      return {
        provider,
        dailyLimitPerCompany,
        appUrl: parseAppUrl(required("APP_URL")),
        from: required("MAIL_FROM"),
        host: required("SMTP_HOST"),
        port,
        // 465 is TLS from the first byte; 587 and 25 upgrade with STARTTLS.
        secure: port === 465,
        // Optional: local mail catchers such as Mailpit accept mail without a login.
        auth: user ? { user, pass: required("SMTP_PASS") } : undefined,
      };
    }

    default:
      throw new Error(`EMAIL_PROVIDER must be log, resend or smtp (got "${provider}")`);
  }
}
