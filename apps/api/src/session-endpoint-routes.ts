import type { FastifyInstance } from "fastify";
import { SessionSchema } from "@meetstack/contracts";
import type { SessionService } from "@meetstack/core";
import type { PublicUrlResolver } from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

export function registerSessionEndpointRoutes(
  app: FastifyInstance,
  sessions: SessionService,
  resolver: PublicUrlResolver,
  limiter: CriticalRateLimiter,
) {
  app.get<{ Params: { code: string } }>(
    "/api/sessions/:code/endpoint",
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      const parsed = SessionSchema.shape.publicCode.safeParse(
        request.params.code.trim().toUpperCase(),
      );
      if (!parsed.success)
        return reply.code(400).send({ message: "Código de sessão inválido" });
      try {
        const quota = await limiter.consume(
          `session-endpoint:${request.ip}`,
          30,
          60,
        );
        if (!quota.allowed)
          return reply
            .header("Retry-After", quota.retryAfterSeconds)
            .code(429)
            .send({ message: "Limite de requisições excedido" });
        const session = await sessions.getSessionByPublicCode(parsed.data);
        if (!session)
          return reply.code(404).send({ message: "Sessão não encontrada" });
        const info = resolver.getEndpointInfo(parsed.data);
        return {
          code: parsed.data,
          toolId: session.toolId,
          ...info,
          qrSvg: info.qrAvailable
            ? await resolver.qrCode(parsed.data, "svg")
            : null,
        };
      } catch {
        return reply
          .code(503)
          .send({ message: "Endereço público indisponível" });
      }
    },
  );
}
