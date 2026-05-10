import { FastifyRequest, FastifyReply } from "fastify";

export async function tenantGuard(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.tenantId) {
    reply.status(403).send({ error: "Tenant context required" });
  }
}
