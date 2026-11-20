import type { FastifyInstance } from "fastify";
import { SessionSchema } from "@meetstack/contracts";
import type { SessionService } from "@meetstack/core";
import type { PublicUrlResolver } from "@meetstack/core/server";
import type { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import type { LivePresentationService } from "@meetstack/module-live-presentations/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

export function registerSessionEndpointRoutes(
  app: FastifyInstance,
  sessions: SessionService,
  resolver: PublicUrlResolver,
  limiter: CriticalRateLimiter,
  raffleService?: LiveRaffleService,
  presentationService?: LivePresentationService,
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
        const code = parsed.data;
        const session = await sessions.getSessionByPublicCode(code);
        let toolId = session?.toolId;

        // If not found in core session store, check raffle and presentation services
        if (!session) {
          if (raffleService) {
            try {
              const rSnap = await raffleService.publicState(code);
              if (rSnap && rSnap.code) {
                toolId = "live-raffle";
              }
            } catch {
              /* ignore */
            }
          }
          if (!toolId && presentationService) {
            try {
              const pSnap = await presentationService.publicState(code);
              if (pSnap && pSnap.code) {
                toolId = "live-presentations";
              }
            } catch {
              /* ignore */
            }
          }
        }

        if (!session && !toolId)
          return reply.code(404).send({ message: "Sessão não encontrada" });

        const info = resolver.getEndpointInfo(code);
        return {
          code,
          toolId: toolId || "live-raffle",
          ...info,
          qrSvg: info.qrAvailable
            ? await resolver.qrCode(code, "svg")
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

