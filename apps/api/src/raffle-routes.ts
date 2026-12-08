import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { RaffleCodeSchema, RaffleEvents } from "@meetstack/contracts";
import { RaffleConflictError } from "@meetstack/core/server";
import {
  RaffleAccessError,
  type LiveRaffleService,
} from "@meetstack/module-live-raffle/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import { raffleRoom, type attachRealtime } from "./realtime.js";

const paramsSchema = z.object({ code: RaffleCodeSchema });
const bearer = (request: FastifyRequest) =>
  request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];

export function registerRaffleRoutes(
  app: FastifyInstance,
  service: LiveRaffleService,
  limiter: CriticalRateLimiter,
  io: ReturnType<typeof attachRealtime>,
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
          error.statusCode === 400)
      )
        return reply
          .status(400)
          .send({ code: "INVALID_INPUT", message: "Dados inválidos" });
      if (error instanceof RaffleAccessError) {
        if (error.statusCode === 401)
          reply.header("WWW-Authenticate", "Bearer");
        return reply.status(error.statusCode).send({
          code: error.statusCode === 404 ? "NOT_FOUND" : "UNAUTHORIZED",
          message: error.message,
        });
      }
      if (error instanceof RaffleConflictError)
        return reply
          .status(409)
          .send({ code: "RAFFLE_CONFLICT", message: error.message });
      return reply.status(503).send({
        code: "RAFFLE_UNAVAILABLE",
        message: "Sorteio indisponível. Tente novamente.",
      });
    });
    routes.post("/api/raffle/sessions", async (request, reply) => {
      const quota = await limiter.consume(`create:${request.ip}`, 10, 60);
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      return reply.status(201).send(await service.create(request.body));
    });
    routes.get("/api/raffle/:code/public", async (request) =>
      service.publicState(paramsSchema.parse(request.params).code),
    );
    routes.get("/api/raffle/:code/admin", async (request) =>
      service.admin(paramsSchema.parse(request.params).code, bearer(request)),
    );
    routes.get("/api/raffle/:code/history", async (request) =>
      service.history(paramsSchema.parse(request.params).code),
    );
    routes.get("/api/raffle/:code/result", async (request) => {
      const { participantId } = z
        .object({ participantId: z.string().uuid() })
        .strict()
        .parse(request.query);
      return service.result(
        paramsSchema.parse(request.params).code,
        participantId,
      );
    });
    routes.post("/api/raffle/:code/participants", async (request, reply) => {
      const { code } = paramsSchema.parse(request.params);
      const quota = await limiter.consume(
        `register:${code}:${request.ip}`,
        60,
        60,
      );
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      const participant = await service.register(code, request.body);
      if (participant.created)
        io.to(raffleRoom(code)).emit(RaffleEvents.participantJoined, {
          count: participant.totalParticipants,
          participantName: participant.name,
        });
      return reply.status(participant.created ? 201 : 200).send(participant);
    });
    routes.post("/api/raffle/:code/registration", async (request) => {
      const { code } = paramsSchema.parse(request.params);
      const snapshot = await service.registration(
        code,
        bearer(request),
        request.body,
      );
      io.to(raffleRoom(code)).emit(RaffleEvents.state, {
        state: snapshot.state,
        registrationsOpen: snapshot.registrationsOpen,
      });
      return snapshot;
    });
    routes.post("/api/raffle/:code/draw", async (request, reply) => {
      const { code } = paramsSchema.parse(request.params);
      const token = bearer(request);
      await service.authorize(code, token);
      const quota = await limiter.consume(`draw:${code}`, 6, 60);
      if (!quota.allowed)
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({ code: "RATE_LIMITED" });
      const draw = await service.draw(code, token, request.body);
      io.to(raffleRoom(code)).emit(RaffleEvents.state, {
        state: "drawing",
        registrationsOpen: false,
      });
      io.to(raffleRoom(code)).emit(RaffleEvents.countdown, {
        roundNumber: draw.roundNumber,
        revealAt: draw.revealAt,
        durationSeconds: 5,
      });

      // Failsafe auto-reveal after reveal window expires (+150ms buffer)
      const delayMs = Math.max(
        0,
        new Date(draw.revealAt).getTime() - Date.now(),
      );
      setTimeout(async () => {
        try {
          const currentSnap = await service.publicState(code);
          if (currentSnap.state === "drawing") {
            const result = await service.reveal(code, token, {
              roundNumber: draw.roundNumber,
            });
            const snapshot = await service.publicState(code);
            io.to(raffleRoom(code)).emit(RaffleEvents.state, {
              state: snapshot.state,
              registrationsOpen: snapshot.registrationsOpen,
            });
            io.to(raffleRoom(code)).emit(RaffleEvents.winners, {
              roundNumber: result.roundNumber,
              winners: result.winners,
            });
          }
        } catch {
          // If already revealed or finished, safe to ignore
        }
      }, delayMs + 150);

      return draw;
    });
    routes.post("/api/raffle/:code/reveal", async (request) => {
      const { code } = paramsSchema.parse(request.params);
      const result = await service.reveal(code, bearer(request), request.body);
      const snapshot = await service.publicState(code);
      io.to(raffleRoom(code)).emit(RaffleEvents.state, {
        state: snapshot.state,
        registrationsOpen: snapshot.registrationsOpen,
      });
      io.to(raffleRoom(code)).emit(RaffleEvents.winners, {
        roundNumber: result.roundNumber,
        winners: result.winners,
      });
      return result;
    });
  });
}
