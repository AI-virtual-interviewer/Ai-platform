import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, test } from "node:test";
import { loadEmailConfig } from "../src/services/email/config.js";
import { isReservedAddress, maskAddresses } from "../src/services/email/index.js";
import { createResendProvider } from "../src/services/email/resend.js";
import { classifySmtpError, createSmtpProvider } from "../src/services/email/smtp.js";
import { candidateInviteEmail, plainName, teamInviteEmail } from "../src/services/email/templates.js";

const message = (to: string) => ({ to, subject: "Hi", html: "<p>Hi</p>", text: "Hi" });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("config: defaults to log and needs nothing else", () => {
  assert.deepEqual(loadEmailConfig({}), {
    provider: "log",
    appUrl: "http://localhost:3000",
    dailyLimits: { perCompany: 50, total: 90 },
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

  const secure = (env: Record<string, string>) => {
    const c = loadEmailConfig({ ...base, EMAIL_PROVIDER: "smtp", SMTP_HOST: "h", ...env });
    return c.provider === "smtp" && c.secure;
  };
  assert.equal(secure({ SMTP_PORT: "2465" }), true);
  assert.equal(secure({ SMTP_PORT: "587" }), false);
  assert.equal(secure({ SMTP_PORT: "8465", SMTP_SECURE: "true" }), true);
  assert.throws(() => secure({ SMTP_SECURE: "yes" }), /true or false/);
});

test("config: a malformed sender is caught before any email is sent", () => {
  const from = (MAIL_FROM: string) =>
    loadEmailConfig({ APP_URL: "https://a.io", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k", MAIL_FROM });
  for (const ok of ["a@acme.io", "InterviewAI <no-reply@mail.acme.io>", '"Acme, Inc." <a@acme.io>', "<a@acme.io>"])
    assert.doesNotThrow(() => from(ok), ok);
  for (const bad of ["InterviewAI no-reply@acme.io", "InterviewAI", "a@acme", "A <a@acme.io", "a@acme.io, b@acme.io"])
    assert.throws(() => from(bad), /MAIL_FROM must look like/, bad);
});

test("names: web addresses are broken up, ordinary names still read the same", () => {
  for (const name of [
    "Verify at https://evil.io/login",
    "evil.com?x=1",
    "evil.io:8080",
    "secure-login.net/verify",
    "203.0.113.5/login",
    "help@evil.io",
    "пример.рф/login",
  ])
    assert.doesNotMatch(plainName(name), /[^\s\u200B][.@:][^\s\u200B]/, name);
  for (const name of ["B.Tech/M.Tech Fresher", "Booking.com", "Node.js/React Developer", "Acme Inc."])
    assert.equal(plainName(name).replaceAll("\u200B", ""), name);
  assert.ok(plainName("x".repeat(255)).length <= 120);
});

test("logs: addresses in provider errors are masked", () => {
  const masked = maskAddresses("550 5.1.1 <jane.doe@gmail.com>: user unknown; bob@acme.io");
  assert.equal(masked, "550 5.1.1 <j***@gmail.com>: user unknown; b***@acme.io");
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
  let requests = 0;
  const respond = globalThis.fetch;
  globalThis.fetch = (...args) => {
    requests++;
    return respond(...args);
  };
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io", paceMs: 0 });
  const to = Array.from({ length: 50 }, (_, i) => (i === 17 ? "bad@acme.io" : `u${i}@acme.io`));
  const results = await provider.send(to.map(message));
  assert.deepEqual(
    results.map((r) => r.status),
    to.map((e) => (e === "bad@acme.io" ? "failed" : "sent"))
  );
  assert.ok(requests <= 13, `${requests} requests`);
});

test("resend: waits and retries when rate limited", async () => {
  let calls = 0;
  globalThis.fetch = async () =>
    ++calls === 1
      ? new Response('{"name":"rate_limit_exceeded"}', { status: 429, headers: { "retry-after": "0.01" } })
      : Response.json({ data: [] });
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io", paceMs: 0 });
  assert.equal((await provider.send([message("a@acme.io")]))[0].status, "sent");
  assert.equal(calls, 2);
});

test("resend: a lost reply is retried with the same key, then reported as unknown", async () => {
  const keys = new Set<string>();
  let calls = 0;
  globalThis.fetch = async (_url, init) => {
    calls++;
    keys.add((init!.headers as Record<string, string>)["Idempotency-Key"]);
    throw new DOMException("timed out", "TimeoutError");
  };
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io", paceMs: 0 });
  assert.equal((await provider.send([message("a@acme.io")]))[0].status, "unknown");
  assert.equal(calls, 3);
  assert.equal(keys.size, 1);
});

test("resend: going silent mid-batch ends at the deadline, not after every address", async () => {
  let calls = 0;
  globalThis.fetch = async (_url, init) => {
    if (++calls === 1) return new Response("{}", { status: 422 });
    return new Promise((_resolve, reject) => {
      // A real socket keeps the process alive; AbortSignal.timeout alone does not.
      const keepAlive = setTimeout(() => {}, 5_000);
      init!.signal!.addEventListener("abort", () => {
        clearTimeout(keepAlive);
        reject(init!.signal!.reason);
      });
    });
  };
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io", paceMs: 0, deadlineMs: 300 });
  const started = Date.now();
  const results = await provider.send(Array.from({ length: 50 }, (_, i) => message(`u${i}@acme.io`)));
  assert.ok(Date.now() - started < 2_000);
  assert.equal(results.filter((r) => r.status === "unknown").length, 25);
  assert.equal(results.filter((r) => r.status === "failed").length, 25);
});

test("smtp: only a permanent recipient refusal blames the address", () => {
  const outcome = (e: object) => {
    const r = classifySmtpError(Object.assign(new Error("x"), e));
    return r.status === "failed" ? r.reason : r.status;
  };
  assert.equal(outcome({ code: "EENVELOPE", command: "RCPT TO", responseCode: 550 }), "rejected");
  assert.equal(outcome({ code: "EENVELOPE", command: "RCPT TO", responseCode: 451 }), "unavailable");
  assert.equal(outcome({ code: "EENVELOPE", command: "MAIL FROM", responseCode: 553 }), "unavailable");
  assert.equal(outcome({ code: "EMESSAGE", command: "DATA", responseCode: 454 }), "unavailable");
  assert.equal(outcome({ code: "EAUTH", responseCode: 535 }), "unavailable");
  assert.equal(outcome({ code: "ESOCKET", syscall: "connect" }), "unavailable");
  assert.equal(outcome({ code: "ETIMEDOUT", timeoutType: "GREETING_TIMEOUT" }), "unavailable");
  assert.equal(outcome({ code: "ETIMEDOUT", timeoutType: "SOCKET_TIMEOUT" }), "unknown");
});

test("resend: quota, bad key and network errors are returned, not thrown", async () => {
  const provider = createResendProvider({ apiKey: "k", from: "a@acme.io" });
  const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  const reason = async () => {
    const [r] = await provider.send([message("a@acme.io")]);
    return r.status === "failed" && r.reason;
  };
  globalThis.fetch = async () => new Response('{"name":"daily_quota_exceeded"}', { status: 429 });
  assert.equal(await reason(), "limit");
  globalThis.fetch = async () => new Response("", { status: 401 });
  assert.equal(await reason(), "unavailable");
  globalThis.fetch = async () => {
    throw refused;
  };
  assert.equal(await reason(), "unavailable");
});

test("smtp: one refused address and one dropped connection do not stop the rest", async (t) => {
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
        else if (line.startsWith("RCPT") && line.includes("drop@")) socket.destroy();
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
  const to = Array.from({ length: 12 }, (_, i) => `u${i}@acme.io`);
  to[1] = "bad@acme.io";
  to[2] = "drop@acme.io";
  const results = await provider.send(to.map(message));
  assert.ok(results[1].status === "failed" && results[1].reason === "rejected");
  assert.equal(results[2].status, "unknown");
  assert.equal(results.filter((r) => r.status === "sent").length, 10);
  assert.equal(received.length, 10);
  assert.ok(received.some((mail) => mail.includes("To: u11@acme.io")));
});

test("smtp: a TLS setup failure is definite, not unconfirmed", async (t) => {
  const server = createServer((socket) => {
    socket.on("error", () => {});
    socket.write("220 plain text, not TLS\r\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const provider = createSmtpProvider({ from: "a@acme.io", host: "127.0.0.1", port, secure: true });
  const [result] = await provider.send([message("a@acme.io")]);
  assert.ok(result.status === "failed" && result.reason === "unavailable");
});

test("smtp: an unreachable server fails every message without hanging", async () => {
  const provider = createSmtpProvider({ from: "a@acme.io", host: "127.0.0.1", port: 1, secure: false });
  const results = await provider.send(Array.from({ length: 12 }, (_, i) => message(`u${i}@acme.io`)));
  assert.equal(results.length, 12);
  assert.ok(results.every((r) => r.status === "failed" && r.reason === "unavailable"));
});
