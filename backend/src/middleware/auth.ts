import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";

export interface UserPayload {
  id: string;
  email: string;
  role: string;
  tenantId: string | null;
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: UserPayload;
    user: UserPayload;
  }
}

export async function authGuard(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    return reply.status(401).send({ error: "Unauthorized" });
  }
}

export function requireRole(...roles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authGuard(request, reply);
    if (reply.sent) return;
    if (!roles.includes(request.user.role)) {
      return reply.status(403).send({ error: "Forbidden" });
    }
  };
}

export async function internalApiGuard(request: FastifyRequest, reply: FastifyReply) {
  const apiKey = request.headers["x-internal-api-key"];
  if (!apiKey || apiKey !== process.env.INTERNAL_API_KEY) {
    return reply.status(401).send({ error: "Unauthorized" });
  }
}
