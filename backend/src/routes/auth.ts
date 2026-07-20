import { FastifyInstance } from "fastify";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "../db/index.js";
import { users, tenants, invitations } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { authGuard } from "../middleware/auth.js";
import { interviewSessions, transcriptEntries, evaluations } from "../db/schema.js";
import Redis from "ioredis";

let redis: Redis;
function getRedis() {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
      lazyConnect: true,
      maxRetriesPerRequest: 3,
    });
    redis.connect().catch((err) => console.error("Redis connection error:", err.message));
  }
  return redis;
}

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(1),
  accountType: z.enum(["candidate", "employer"]).default("candidate"),
  companyName: z.string().min(1).max(255).optional(),
  inviteToken: z.string().optional(),
});

function tenantSlug(companyName: string): string {
  const base = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "company"}-${randomBytes(3).toString("hex")}`;
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export default async function authRoutes(app: FastifyInstance) {
  // Register
  app.post("/api/v1/auth/register", async (request, reply) => {
    const body = registerSchema.parse(request.body);

    const existing = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
    if (existing.length > 0) {
      return reply.status(409).send({ error: "Email already registered" });
    }

    let role = "candidate";
    let tenantId: string | null = null;
    let teammateInviteId: string | null = null;

    if (body.inviteToken) {
      const [invite] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.token, body.inviteToken))
        .limit(1);

      if (!invite || invite.status !== "pending" || invite.expiresAt.getTime() < Date.now()) {
        return reply.status(400).send({ error: "Invitation is invalid or has expired" });
      }
      if (invite.email !== body.email.toLowerCase()) {
        return reply
          .status(400)
          .send({ error: "This invitation was sent to a different email address" });
      }
      if (invite.kind === "teammate") {
        role = invite.inviteRole || "employer_viewer";
        tenantId = invite.tenantId;
        teammateInviteId = invite.id;
      }
      // Candidate invites stay pending here; they are consumed by the
      // accept route, which creates the interview session.
    } else if (body.accountType === "employer") {
      if (!body.companyName) {
        return reply.status(400).send({ error: "Company name is required for employer accounts" });
      }
      const [tenant] = await db
        .insert(tenants)
        .values({ name: body.companyName, slug: tenantSlug(body.companyName) })
        .returning();
      role = "employer_admin";
      tenantId = tenant.id;
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const [user] = await db
      .insert(users)
      .values({
        email: body.email,
        passwordHash,
        fullName: body.fullName,
        role,
        tenantId,
        authProvider: "email",
      })
      .returning();

    if (teammateInviteId) {
      await db
        .update(invitations)
        .set({ status: "accepted" })
        .where(and(eq(invitations.id, teammateInviteId), eq(invitations.status, "pending")));
    }

    const payload = { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId };
    const accessToken = app.jwt.sign(payload, { expiresIn: process.env.JWT_EXPIRES_IN || "15m" });
    const refreshToken = app.jwt.sign(payload, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" });

    reply.setCookie("refreshToken", refreshToken, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
    });

    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      accessToken,
    };
  });

  // Login
  app.post("/api/v1/auth/login", async (request, reply) => {
    const body = loginSchema.parse(request.body);

    const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
    if (!user || !user.passwordHash) {
      return reply.status(401).send({ error: "Invalid credentials" });
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      return reply.status(401).send({ error: "Invalid credentials" });
    }

    const payload = { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId };
    const accessToken = app.jwt.sign(payload, { expiresIn: process.env.JWT_EXPIRES_IN || "15m" });
    const refreshToken = app.jwt.sign(payload, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" });

    reply.setCookie("refreshToken", refreshToken, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
    });

    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      accessToken,
    };
  });

  // Refresh token — with revocation check
  app.post("/api/v1/auth/refresh", async (request, reply) => {
    const token = request.cookies.refreshToken;
    if (!token) {
      return reply.status(401).send({ error: "No refresh token" });
    }

    try {
      // Check if token is revoked
      const isRevoked = await getRedis().get(`revoked:${token}`);
      if (isRevoked) {
        return reply.status(401).send({ error: "Token has been revoked" });
      }

      const payload = app.jwt.verify<{ id: string; email: string; role: string; tenantId: string | null }>(token);
      const accessToken = app.jwt.sign(
        { id: payload.id, email: payload.email, role: payload.role, tenantId: payload.tenantId },
        { expiresIn: process.env.JWT_EXPIRES_IN || "15m" }
      );
      return { accessToken };
    } catch {
      return reply.status(401).send({ error: "Invalid refresh token" });
    }
  });

  // Logout — revoke refresh token
  app.post("/api/v1/auth/logout", async (request, reply) => {
    const token = request.cookies.refreshToken;
    if (token) {
      // Revoke for 7 days (refresh token TTL)
      await getRedis().set(`revoked:${token}`, "1", "EX", 7 * 24 * 60 * 60);
    }
    reply.clearCookie("refreshToken", { path: "/" });
    return { ok: true };
  });

  // Delete account — GDPR right to erasure
  app.delete("/api/v1/auth/account", { preHandler: authGuard }, async (request, reply) => {
    const userId = request.user.id;

    // Delete all user sessions (cascades to transcripts + evaluations)
    await db.delete(interviewSessions).where(eq(interviewSessions.candidateId, userId));

    // Delete the user
    await db.delete(users).where(eq(users.id, userId));

    // Revoke refresh token
    const token = request.cookies.refreshToken;
    if (token) {
      await getRedis().set(`revoked:${token}`, "1", "EX", 7 * 24 * 60 * 60);
    }
    reply.clearCookie("refreshToken", { path: "/" });

    return { ok: true, message: "Account and all associated data deleted" };
  });

  // Get current user
  app.get("/api/v1/auth/me", { preHandler: authGuard }, async (request) => {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        tenantId: users.tenantId,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, request.user.id))
      .limit(1);

    if (!user) {
      return { error: "User not found" };
    }
    return { user };
  });
}
