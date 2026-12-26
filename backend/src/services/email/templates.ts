import type { EmailMessage } from "./types.js";

type Content = Omit<EmailMessage, "to">;

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

// Names and titles are user input; keep them on one line in subjects and text.
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

const MAX_NAME = 120;

/**
 * Prepares a name for the email body. Employers choose these names and they are
 * mailed from our domain, so a web address in one must not become clickable:
 * an invisible space after each dot, "@" and ":" stops mail apps linking it
 * while "Booking.com" or "B.Tech/M.Tech" still reads normally.
 */
export function plainName(value: string): string {
  return shortName(value).replace(/([.\u3002\uFF0E\uFF61@:])(?=\S)/g, "$1\u200B");
}

function shortName(value: string): string {
  const line = oneLine(value);
  return line.length > MAX_NAME ? `${line.slice(0, MAX_NAME - 1).trimEnd()}…` : line;
}

const formatExpiry = (date: Date) =>
  `${date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })} UTC`;

function render(input: {
  subject: string;
  heading: string;
  paragraphs: string[];
  button: { label: string; url: string };
  footer: string;
}): Content {
  const { subject, heading, paragraphs, button, footer } = input;
  const url = escapeHtml(button.url);
  const p = (text: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#333333">${escapeHtml(text)}</p>`;

  return {
    subject,
    text: [heading, ...paragraphs, `${button.label}:\n${button.url}`, footer].join("\n\n"),
    html: `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f6f5f2;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px"><tr><td style="padding:32px">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#111111">${escapeHtml(heading)}</h1>
${paragraphs.map(p).join("\n")}
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;padding:12px 24px;background:#1f2937;color:#ffffff;text-decoration:none;border-radius:6px;font-size:15px;font-weight:bold">${escapeHtml(button.label)}</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#666666">If the button does not work, open this link:<br><a href="${url}" style="color:#1f2937;word-break:break-all">${url}</a></p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#666666">${escapeHtml(footer)}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`,
  };
}

export function candidateInviteEmail(data: {
  companyName: string;
  jobTitle: string;
  durationMinutes: number;
  expiresAt: Date;
  url: string;
}): Content {
  const company = plainName(data.companyName);
  const job = plainName(data.jobTitle);
  return render({
    subject: `Interview invitation: ${shortName(data.jobTitle)} at ${shortName(data.companyName)}`,
    heading: `You're invited to interview for ${job}`,
    paragraphs: [
      `${company} has invited you to a video interview with an AI interviewer. It takes about ${data.durationMinutes} minutes, and you can start whenever you're ready.`,
      `This link is only for you and can be used once. Sign in or create an account with the email address this was sent to. The link expires on ${formatExpiry(data.expiresAt)}.`,
    ],
    button: { label: "View your invitation", url: data.url },
    footer: "If you weren't expecting this invitation, you can ignore this email.",
  });
}

export function teamInviteEmail(data: {
  companyName: string;
  inviterName: string;
  role: "employer_admin" | "employer_viewer";
  expiresAt: Date;
  url: string;
}): Content {
  const company = plainName(data.companyName);
  const access = data.role === "employer_admin" ? "an admin" : "a viewer (read-only)";
  return render({
    subject: `Join ${shortName(data.companyName)}'s hiring team on InterviewAI`,
    heading: `Join ${company}'s hiring team`,
    paragraphs: [
      `${plainName(data.inviterName)} has invited you to join ${company} on InterviewAI as ${access}.`,
      `Create an account with the email address this was sent to. The link expires on ${formatExpiry(data.expiresAt)}.`,
    ],
    button: { label: "Accept invitation", url: data.url },
    footer: "If you weren't expecting this invitation, you can ignore this email.",
  });
}
