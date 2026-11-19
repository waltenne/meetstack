import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import { PresentationSocketAuthSchema } from "@meetstack/contracts";
import {
  PresentationConflictError,
  PresentationNotFoundError,
} from "@meetstack/core/server";
import {
  PresentationAccessError,
  type LivePresentationService,
} from "@meetstack/module-live-presentations/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import type { attachPresentationRealtime } from "./realtime.js";

const bearer = (request: FastifyRequest) =>
  request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
const codeOf = (request: FastifyRequest) =>
  z
    .object({ code: PresentationSocketAuthSchema.shape.code })
    .parse(request.params).code;
const idOf = (request: FastifyRequest) =>
  z.object({ id: z.string().uuid() }).parse(request.params).id;

export function registerPresentationRoutes(
  app: FastifyInstance,
  service: LivePresentationService,
  limiter: CriticalRateLimiter,
  realtime: ReturnType<typeof attachPresentationRealtime>,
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
        return reply.code(400).send({ message: "Dados inválidos" });
      if (error instanceof PresentationAccessError) {
        if (error.statusCode === 401)
          reply.header("WWW-Authenticate", "Bearer");
        return reply.code(error.statusCode).send({ message: error.message });
      }
      if (error instanceof PresentationNotFoundError)
        return reply.code(404).send({ message: error.message });
      if (error instanceof PresentationConflictError)
        return reply.code(409).send({ message: error.message });
      return reply.code(503).send({ message: "Apresentação indisponível" });
    });
    async function quota(
      request: FastifyRequest,
      reply: FastifyReply,
      key: string,
      count: number,
    ) {
      const result = await limiter.consume(
        `presentation:${key}:${request.ip}`,
        count,
        60,
      );
      if (!result.allowed) {
        reply
          .header("Retry-After", result.retryAfterSeconds)
          .code(429)
          .send({ message: "Limite de requisições excedido" });
        return false;
      }
      return true;
    }
    routes.post("/api/presentations/decks", async (request, reply) => {
      if (!(await quota(request, reply, "create", 10))) return;
      return reply.code(201).send(await service.createDeck(request.body));
    });
    routes.get("/api/presentations/decks/:id", (request) =>
      service.getDeck(idOf(request), bearer(request)),
    );
    routes.put("/api/presentations/decks/:id", (request) =>
      service.updateDeck(idOf(request), request.body, bearer(request)),
    );
    routes.post("/api/presentations/sessions", async (request, reply) => {
      const { deckId } = z
        .object({ deckId: z.string().uuid() })
        .strict()
        .parse(request.body);
      if (!(await quota(request, reply, "session", 20))) return;
      return reply
        .code(201)
        .send(await service.createSession(deckId, bearer(request)));
    });
    routes.get("/api/presentations/:code/public", (request) =>
      service.publicState(codeOf(request)),
    );
    routes.get("/api/presentations/:code/deck", (request) =>
      service.publicDeck(codeOf(request)),
    );
    routes.get("/api/presentations/:code/admin", (request) =>
      service.admin(codeOf(request), bearer(request)),
    );
    for (const [path, method] of [
      ["nav", "navigate"],
      ["blackout", "blackout"],
      ["timer", "timer"],
      ["links", "releaseLink"],
    ] as const) {
      routes.post(
        `/api/presentations/:code/${path}`,
        async (request, reply) => {
          const code = codeOf(request);
          await service.authorize(code, bearer(request));
          if (!(await quota(request, reply, `command:${code}`, 240))) return;
          const state = await service[method](
            code,
            request.body,
            bearer(request),
          );
          realtime.publish(code, state, path);
          return state;
        },
      );
    }
    routes.post("/api/presentations/:code/end", async (request) => {
      const code = codeOf(request);
      const state = await service.end(code, bearer(request));
      realtime.publish(code, state, "end");
      return state;
    });
    routes.post(
      "/api/presentations/:code/reactions",
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await quota(request, reply, `reaction:${code}`, 30))) return;
        const state = await service.react(code, request.body);
        const reaction = state.recentReactions.at(-1);
        if (reaction) realtime.reaction(code, reaction);
        return { reactions: state.reactions };
      },
    );
  });
}
