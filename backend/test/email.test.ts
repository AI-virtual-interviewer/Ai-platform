import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, test } from "node:test";
import { loadEmailConfig } from "../src/services/email/config.js";
import { isReservedAddress } from "../src/services/email/index.js";
import { createResendProvider } from "../src/services/email/resend.js";
import { createSmtpProvider } from "../src/services/email/smtp.js";
import { candidateInviteEmail, teamInviteEmail } from "../src/services/email/templates.js";

const message = (to: string) => ({ to, subject: "Hi", html: "<p>Hi</p>", text: "Hi" });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("config: defaults to log and needs nothing else", () => {
  assert.deepEqual(loadEmailConfig({}), {
    provider: "log",
    appUrl: "http://localhost:3000",
    dailyLimitPerCompany: 50,
  });
});

test("config: rejects incomplete or unknown providers", () => {
  const base = { APP_URL: "https://app.acme.io/", MAIL_FROM: "a@acme.io" };
  assert.throws(() => loadEmailConfig({ ...base, EMAIL_PROVIDER: "resend" }), /RESEND_API_KEY/);
  assert.throws(() => loadEmailConfig({ ...base, EMAIL_PROVIDER: "smtp" }), /SMTP_HOST/);
  assert.throws(() => loadEmailConfig({ EMAIL_PROVIDER: "resend" }), /APP_URL/);
  assert.throws(() => loadEmailConfig({ EMAIL_PROVIDER: "pigeon" }), /must be log, resend or smtp/);
  assert.throws(() => loadEmailConfig({ APP_URL: "app.acme.io" }), /full URL/);
  for (const value of ["0", "abc", "1.5"])
    assert.throws(() => loadEmailConfig({ EMAIL_DAILY_LIMIT_PER_COMPANY: value }), /whole number/);
});

test("config: switching provider only needs env", () => {
  const base = { APP_URL: "https://app.acme.io/", MAIL_FROM: "a@acme.io" };
  const resend = loadEmailConfig({ ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k" });
  const smtp = loadEmailConfig({ ...base, EMAIL_PROVIDER: "smtp", SMTP_HOST: "h", SMTP_PORT: "465" });
  assert.equal(resend.appUrl, "https://app.acme.io");
  assert.equal(smtp.provider === "smtp" && smtp.secure, true);
});

test("reserved test domains are recognised, real ones are not", () => {
  for (const e of ["a@x.test", "a@example.com", "a@mail.example.org", "a@b.invalid"])
    assert.equal(isReservedAddress(e), true, e);
  for (const e of ["a@gmail.com", "a@myexample.com", "a@test.io", "a@latest"])
    assert.equal(isReservedAddress(e), false, e);
});

test("templates: escape HTML and keep subjects on one line", () => {
  const url = "https://app.acme.io/invite/t";
  const expiresAt = new Date("2027-01-02T15:30:00Z");
  const candidate = candidateInviteEmail({
    companyName: "A & B",
    jobTitle: "<script>x</script>\r\nBcc: evil@x.io",
    durationMinutes: 30,
    expiresAt,
    url,
  });
  assert.doesNotMatch(candidate.subject, /[\r\n]/);
  assert.doesNotMatch(candidate.html, /<script>/);
  assert.match(candidate.html, /A &amp; B/);
  assert.match(candidate.text, /2 January 2027.*15:30 UTC/);
  assert.ok(candidate.text.includes(url) && candidate.html.includes(url));

  const team = teamInviteEmail({
    companyName: "Acme",
    inviterName: "Sam",
    role: "employer_viewer",
    expiresAt,
    url,
  });
  assert.match(team.text, /Sam has invited you to join Acme .* a viewer/);
});

test("resend: one request per batch", async () => {
  const bodies: any[] = [];
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init!.body as string));
    return Response.json({ data: [] });
  };
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io" });
  const results = await provider.send(Array.from({ length: 50 }, (_, i) => message(`u${i}@acme.io`)));
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].length, 50);
  assert.ok(results.every((r) => r.status === "sent"));
});

test("resend: one bad address does not block the others", async () => {
  globalThis.fetch = async (_url, init) =>
    (init!.body as string).includes("bad@")
      ? Response.json({ message: "invalid to" }, { status: 422 })
      : Response.json({ data: [] });
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io" });
  const results = await provider.send([message("a@acme.io"), message("bad@acme.io"), message("c@acme.io")]);
  assert.deepEqual(results.map((r) => r.status), ["sent", "failed", "sent"]);
});

test("resend: quota, bad key and network errors are returned, not thrown", async () => {
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io" });
  const reason = async () => {
    const [r] = await provider.send([message("a@acme.io")]);
    return r.status === "failed" && r.reason;
  };
  globalThis.fetch = async () => new Response("", { status: 429 });
  assert.equal(await reason(), "limit");
  globalThis.fetch = async () => new Response("", { status: 401 });
  assert.equal(await reason(), "unavailable");
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  assert.equal(await reason(), "unavailable");
});

test("smtp: delivers to a real socket and reports a refused recipient", async (t) => {
  const received: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    let inData = false;
    let buffer = "";
    let mail = "";
    socket.on("error", () => {});
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      let end: number;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            received.push(mail);
            mail = "";
            socket.write("250 ok\r\n");
          } else mail += `${line}\n`;
        } else if (line === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else if (line.startsWith("RCPT") && line.includes("bad@")) socket.write("550 no such user\r\n");
        else socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    for (const socket of sockets) socket.destroy();
  });

  const provider = createSmtpProvider({
    from: "InterviewAI <a@acme.io>",
    host: "127.0.0.1",
    port: (server.address() as AddressInfo).port,
    secure: false,
  });
  const results = await provider.send([message("ok@acme.io"), message("bad@acme.io")]);
  assert.equal(results[0].status, "sent");
  assert.ok(results[1].status === "failed" && results[1].reason === "rejected");
  assert.equal(received.length, 1);
  assert.match(received[0], /To: ok@acme\.io/);
});

test("smtp: an unreachable server fails every message without hanging", async () => {
  const provider = createSmtpProvider({ from: "a@acme.io", host: "127.0.0.1", port: 1, secure: false });
  const results = await provider.send(Array.from({ length: 12 }, (_, i) => message(`u${i}@acme.io`)));
  assert.equal(results.length, 12);
  assert.ok(results.every((r) => r.status === "failed" && r.reason === "unavailable"));
});
