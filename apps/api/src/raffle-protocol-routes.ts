import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  RaffleCodeSchema,
  RaffleCreateSchema,
  RaffleParticipantInputSchema,
} from "@meetstack/contracts";
import type { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

export function registerRaffleProtocolRoutes(
  app: FastifyInstance,
  service: LiveRaffleService,
  limiter: CriticalRateLimiter,
) {
  app.register(async (routes) => {
    routes.addHook("onRequest", async (_request, reply) => {
      reply.header("Cache-Control", "no-store");
    });

    routes.setErrorHandler((error, _request, reply) => {
      if (
        error instanceof z.ZodError ||
        (error instanceof Error &&
          "statusCode" in error &&
          (error as { statusCode: number }).statusCode === 400)
      )
        return reply
          .status(400)
          .send({ code: "INVALID_INPUT", message: "Dados inválidos" });
      if (error instanceof Error && "statusCode" in error) {
        const statusCode = (error as { statusCode: number }).statusCode;
        if (statusCode === 401) reply.header("WWW-Authenticate", "Bearer");
        return reply.status(statusCode).send({
          code: statusCode === 404 ? "NOT_FOUND" : "UNAUTHORIZED",
          message: error.message,
        });
      }
      return reply.status(503).send({
        code: "RAFFLE_UNAVAILABLE",
        message: "Sorteio indisponível. Tente novamente.",
      });
    });

    // POST /api/raffle/protocol/create
    routes.post("/api/raffle/protocol/create", async (request, reply) => {
      const quota = await limiter.consume(
        `protocol:create:${request.ip}`,
        10,
        60,
      );
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      const input = RaffleCreateSchema.parse(request.body);
      const result = await service.create(input);
      return reply.status(201).send(result);
    });

    // POST /api/raffle/protocol/register
    routes.post("/api/raffle/protocol/register", async (request, reply) => {
      const input = z
        .object({
          code: RaffleCodeSchema,
          raffleInput: RaffleParticipantInputSchema,
        })
        .strict()
        .parse(request.body);
      const quota = await limiter.consume(
        `protocol:register:${input.code}:${request.ip}`,
        60,
        60,
      );
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      const result = await service.register(input.code, input.raffleInput);
      return reply.status(result.created ? 201 : 200).send(result);
    });

    // POST /api/raffle/protocol/admin
    routes.post("/api/raffle/protocol/admin", async (request) => {
      const input = z
        .object({
          code: RaffleCodeSchema,
          hostToken: z.string(),
        })
        .strict()
        .parse(request.body);
      return service.admin(input.code, input.hostToken);
    });

    // POST /api/raffle/protocol/reveal
    routes.post("/api/raffle/protocol/reveal", async (request) => {
      const input = z
        .object({
          code: RaffleCodeSchema,
          hostToken: z.string(),
          roundNumber: z.number().int().positive(),
        })
        .strict()
        .parse(request.body);
      return service.reveal(input.code, input.hostToken, {
        roundNumber: input.roundNumber,
      });
    });

    // POST /api/raffle/protocol/draw
    routes.post("/api/raffle/protocol/draw", async (request, reply) => {
      const input = z
        .object({
          code: RaffleCodeSchema,
          hostToken: z.string(),
          roundNumber: z.number().int().positive(),
          count: z.number().int().positive(),
        })
        .strict()
        .parse(request.body);
      const quota = await limiter.consume(`protocol:draw:${input.code}`, 6, 60);
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      return service.draw(input.code, input.hostToken, {
        roundNumber: input.roundNumber,
        count: input.count,
      });
    });

    // POST /api/raffle/protocol/registration
    routes.post("/api/raffle/protocol/registration", async (request) => {
      const input = z
        .object({
          code: RaffleCodeSchema,
          hostToken: z.string(),
          state: z.enum(["open", "closed"]),
        })
        .strict()
        .parse(request.body);
      return service.registration(input.code, input.hostToken, {
        state: input.state,
      });
    });
  });
}
