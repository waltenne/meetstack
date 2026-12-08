import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  MascotRacerError,
  type MascotRacerService,
} from "@meetstack/module-mascot-racer/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

function readWorkspaceId(request: FastifyRequest): string {
  const header = request.headers["x-workspace-id"];
  if (Array.isArray(header)) return header[0] ?? "default";
  return typeof header === "string" && header.trim()
    ? header.trim()
    : "default";
}

function bearerToken(request: FastifyRequest): string | undefined {
  return request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
}

export function registerMascotRacerRoutes(
  app: FastifyInstance,
  service: MascotRacerService,
  limiter: CriticalRateLimiter,
) {
  app.register(async (routes) => {
    routes.setErrorHandler((error, _request, reply) => {
      if (error instanceof z.ZodError) {
        return reply.code(400).send({
          code: "INVALID_INPUT",
          message: "Dados inválidos",
          details: error.flatten(),
        });
      }
      if (error instanceof MascotRacerError) {
        return reply.code(error.statusCode).send({
          code: error.code,
          message: error.message,
        });
      }
      return reply.code(500).send({
        code: "MASCOT_RACER_ERROR",
        message: "Erro interno no Mascot Racer",
      });
    });

    routes.get<{ Querystring: { includeArchived?: string } }>(
      "/api/mascot-racer/races",
      async (request) => {
        const ws = readWorkspaceId(request);
        const includeArchived = request.query?.includeArchived === "true";
        return { races: service.listRaces(ws, includeArchived) };
      },
    );

    routes.post("/api/mascot-racer/races", async (request, reply) => {
      const ws = readWorkspaceId(request);
      const race = service.createRace(request.body, ws);
      // Immediately provision the race's permanent operational session & join code
      await service.createSession(race.id, ws);
      return reply.code(201).send(service.getRace(race.id, ws));
    });

    routes.patch<{ Params: { id: string } }>(
      "/api/mascot-racer/races/:id",
      async (request, reply) => {
        const ws = readWorkspaceId(request);
        return reply
          .type("application/json")
          .send(service.updateRace(request.params.id, request.body, ws));
      },
    );

    routes.post<{ Params: { id: string } }>(
      "/api/mascot-racer/races/:id/duplicate",
      async (request, reply) => {
        const ws = readWorkspaceId(request);
        const copy = service.duplicateRace(request.params.id, ws);
        await service.createSession(copy.id, ws);
        return reply.code(201).send(service.getRace(copy.id, ws));
      },
    );

    routes.get<{ Params: { id: string } }>(
      "/api/mascot-racer/races/:id/session",
      async (request) => {
        const ws = readWorkspaceId(request);
        return service.createSession(request.params.id, ws);
      },
    );

    routes.post<{
      Params: { id: string };
      Body: { active?: boolean };
    }>("/api/mascot-racer/races/:id/status", async (request) => {
      const ws = readWorkspaceId(request);
      const active = Boolean(request.body?.active);
      return service.setRaceActive(request.params.id, active, ws);
    });

    routes.delete<{ Params: { id: string } }>(
      "/api/mascot-racer/races/:id",
      async (request, reply) => {
        const ws = readWorkspaceId(request);
        service.deleteRace(request.params.id, ws);
        return reply.code(204).send();
      },
    );

    routes.get("/api/mascot-racer/mascots", async (request) => {
      const ws = readWorkspaceId(request);
      return { mascots: service.listMascots(ws) };
    });

    routes.post("/api/mascot-racer/mascots", async (_request, reply) => {
      return reply.code(410).send({
        code: "CUSTOM_MASCOT_UPLOAD_DEPRECATED",
        message:
          "Upload de mascotes personalizados foi descontinuado. Utilize o catálogo nativo.",
      });
    });

    routes.delete<{ Params: { id: string } }>(
      "/api/mascot-racer/mascots/:id",
      async (_request, reply) => {
        return reply.code(410).send({
          code: "CUSTOM_MASCOT_UPLOAD_DEPRECATED",
          message:
            "Gerenciamento de mascotes personalizados foi descontinuado.",
        });
      },
    );

    routes.post<{ Params: { id: string } }>(
      "/api/mascot-racer/races/:id/sessions",
      async (request, reply) => {
        const quota = await limiter.consume(
          `racer:create:${request.ip}`,
          10,
          60,
        );
        if (!quota.allowed) {
          return reply.code(429).send({ code: "RATE_LIMITED" });
        }
        const ws = readWorkspaceId(request);
        return reply
          .code(201)
          .send(await service.createSession(request.params.id, ws));
      },
    );

    routes.get<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/public",
      async (request) => service.getPublicState(request.params.code),
    );

    routes.get<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/admin",
      async (request) =>
        service.getAdminState(request.params.code, bearerToken(request)),
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/join",
      async (request, reply) => {
        const quota = await limiter.consume(
          `racer:join:${request.params.code}:${request.ip}`,
          600,
          60,
        );
        if (!quota.allowed) {
          return reply.code(429).send({ code: "RATE_LIMITED" });
        }
        return service.joinParticipant(request.params.code, request.body);
      },
    );

    routes.post<{ Params: { code: string; participantId: string } }>(
      "/api/mascot-racer/sessions/:code/participants/:participantId/selection",
      async (request, reply) => {
        const quota = await limiter.consume(
          `racer:select:${request.params.code}:${request.params.participantId}`,
          120,
          60,
        );
        if (!quota.allowed) {
          return reply.code(429).send({ code: "RATE_LIMITED" });
        }
        return service.updateParticipantSelection(
          request.params.code,
          request.params.participantId,
          request.body,
        );
      },
    );

    routes.delete<{ Params: { code: string; participantId: string } }>(
      "/api/mascot-racer/sessions/:code/participants/:participantId",
      async (request) =>
        service.removeParticipant(
          request.params.code,
          bearerToken(request),
          request.params.participantId,
        ),
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/registration",
      async (request) => {
        const { open } = z.object({ open: z.boolean() }).parse(request.body);
        return service.setRegistration(
          request.params.code,
          bearerToken(request),
          open,
        );
      },
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/start",
      async (request) => {
        const body = z
          .object({ skipCountdown: z.boolean().optional() })
          .optional()
          .parse(request.body);
        return service.startRace(
          request.params.code,
          bearerToken(request),
          body,
        );
      },
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/reveal",
      async (request) =>
        service.revealRace(request.params.code, bearerToken(request)),
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/next-round",
      async (request) =>
        service.nextRound(request.params.code, bearerToken(request)),
    );

    routes.post<{ Params: { code: string } }>(
      "/api/mascot-racer/sessions/:code/finish",
      async (request) =>
        service.finishSession(request.params.code, bearerToken(request)),
    );
  });
}
