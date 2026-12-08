import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { QuizActivitySchema } from "@meetstack/contracts";
import {
  InteractionError,
  LiveInteractionService,
} from "@meetstack/module-live-interactions/server";

export function registerInteractionRoutes(
  app: FastifyInstance,
  service: LiveInteractionService,
) {
  app.setErrorHandler((error: unknown, _req, reply) => {
    const err = error as any;
    if (err instanceof InteractionError || err?.name === "InteractionError") {
      return reply.code(err.statusCode || 400).send({ message: err.message });
    }
    if (error instanceof z.ZodError) {
      return reply.code(400).send({
        message: error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
    }
    return reply.code(500).send({ message: "Erro interno nas interações" });
  });

  app.post("/api/interactions/rooms", async (req, reply) => {
    const body = z
      .object({
        title: z.string().trim().min(1).max(160),
        quiz: QuizActivitySchema,
        presentationCode: z.string().optional(),
      })
      .parse(req.body);
    const created = service.createRoom(body);
    return reply.code(201).send(created);
  });

  app.get("/api/interactions/rooms/:code/state", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    const { participantId } = z
      .object({ participantId: z.string().optional() })
      .parse(req.query);
    return service.getPublicState(code, participantId);
  });

  app.post("/api/interactions/rooms/:code/join", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    const body = z
      .object({
        participantId: z.string().min(1),
        name: z.string().trim().min(1).max(80),
      })
      .parse(req.body);
    return service.joinParticipant(code, body);
  });

  const getToken = (req: { headers: Record<string, unknown> }) => {
    const auth = req.headers.authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      return auth.slice(7).trim();
    }
    return undefined;
  };

  app.post("/api/interactions/rooms/:code/open", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    return service.openQuestion(code, getToken(req));
  });

  app.post("/api/interactions/rooms/:code/close", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    return service.closeQuestion(code, getToken(req));
  });

  app.post("/api/interactions/rooms/:code/answer", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    const body = z
      .object({
        participantId: z.string().min(1),
        selectedIndex: z.number().int().min(0),
      })
      .parse(req.body);
    return service.submitAnswer(code, body);
  });

  app.post("/api/interactions/rooms/:code/reveal", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    return service.revealAnswer(code, getToken(req));
  });

  app.post("/api/interactions/rooms/:code/leaderboard", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    return service.showLeaderboard(code, getToken(req));
  });

  app.post("/api/interactions/rooms/:code/next", async (req) => {
    const { code } = z.object({ code: z.string() }).parse(req.params);
    return service.nextQuestion(code, getToken(req));
  });
}
