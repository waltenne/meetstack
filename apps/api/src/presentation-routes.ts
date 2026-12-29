import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import {
  PresentationDeckCreateSchema,
  PresentationDeckUpdateSchema,
  PresentationSocketAuthSchema,
} from "@meetstack/contracts";
import {
  PresentationConflictError,
  PresentationNotFoundError,
  type ModuleSettingsService,
} from "@meetstack/core/server";
import {
  PresentationAccessError,
  type LivePresentationService,
} from "@meetstack/module-live-presentations/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import type { attachPresentationRealtime } from "./realtime.js";
import { RedisUnavailableError } from "@meetstack/core/server";
import type { PresentationPairingService } from "./presentation-pairing-service.js";

const bearer = (request: FastifyRequest) => {
  const token = request.headers.authorization
    ?.match(/^Bearer (.+)$/)?.[1]
    ?.trim();
  return token && token !== "undefined" && token !== "null" ? token : undefined;
};
const hostTokenOf = (request: FastifyRequest) => {
  const fromBearer = bearer(request);
  if (fromBearer) return fromBearer;
  const header = request.headers["x-host-token"];
  const raw = Array.isArray(header) ? header[0] : header;
  const trimmed = typeof raw === "string" ? raw.trim() : undefined;
  return trimmed && trimmed !== "undefined" && trimmed !== "null"
    ? trimmed
    : undefined;
};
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
  moduleSettings?: ModuleSettingsService,
  pairingService?: PresentationPairingService,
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
      if (error instanceof RedisUnavailableError)
        return reply.code(503).send({
          message: "Serviço de pareamento temporariamente indisponível",
        });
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
      const input = PresentationDeckCreateSchema.parse(request.body);
      const workspaceId =
        typeof request.headers["x-workspace-id"] === "string"
          ? request.headers["x-workspace-id"]
          : undefined;
      if (
        moduleSettings &&
        !moduleSettings.isSourceEnabled(input.source, workspaceId)
      )
        return reply.code(403).send({
          code: "PRESENTATION_SOURCE_DISABLED",
          message: "Fonte de apresentação desabilitada pelo administrador",
        });
      return reply.code(201).send(await service.createDeck(input));
    });
    routes.get("/api/presentations/decks/:id", (request) =>
      service.getDeck(idOf(request), bearer(request)),
    );
    routes.put("/api/presentations/decks/:id", async (request, reply) => {
      const input = PresentationDeckUpdateSchema.parse(request.body);
      const workspaceId =
        typeof request.headers["x-workspace-id"] === "string"
          ? request.headers["x-workspace-id"]
          : undefined;
      if (
        input.source &&
        moduleSettings &&
        !moduleSettings.isSourceEnabled(input.source, workspaceId)
      )
        return reply.code(403).send({
          code: "PRESENTATION_SOURCE_DISABLED",
          message: "Fonte de apresentação desabilitada pelo administrador",
        });
      return service.updateDeck(idOf(request), input, bearer(request));
    });
    routes.post("/api/presentations/sessions", async (request, reply) => {
      const { deckId } = z
        .object({ deckId: z.string().uuid() })
        .strict()
        .parse(request.body);
      if (!(await quota(request, reply, "session", 20))) return;
      if (moduleSettings) {
        const deck = await service.getDeck(deckId, bearer(request));
        const workspaceId =
          typeof request.headers["x-workspace-id"] === "string"
            ? request.headers["x-workspace-id"]
            : undefined;
        const resolved = moduleSettings.get(
          "presentations",
          workspaceId,
        ).effective;
        if (
          !resolved.sources[deck.source].enabled &&
          resolved.existingPresentationPolicy === "block_execution"
        )
          return reply.code(403).send({
            code: "PRESENTATION_SOURCE_EXECUTION_BLOCKED",
            message: "A execução desta fonte foi bloqueada pelo administrador",
          });
      }
      return reply
        .code(201)
        .send(await service.createSession(deckId, bearer(request)));
    });
    routes.get("/api/presentations/:code/public", (request) =>
      service.publicState(codeOf(request)),
    );
    routes.get("/api/presentations/:code/deck", (request) => {
      const code = codeOf(request);
      const token = hostTokenOf(request);
      return token ? service.stageDeck(code, token) : service.publicDeck(code);
    });
    routes.get("/api/presentations/:code/stage-deck", (request) =>
      service.stageDeck(codeOf(request), hostTokenOf(request)),
    );
    routes.get("/api/presentations/:code/admin", async (request) => {
      const code = codeOf(request);
      const token = bearer(request);
      if (token && pairingService) {
        const verified = await pairingService.verifyRemoteToken(code, token);
        if (verified) return service.hostState(code);
      }
      return service.admin(code, token);
    });
    routes.post("/api/presentations/:code/playback", async (request, reply) => {
      const code = codeOf(request);
      await service.authorizeControl(code, bearer(request));
      if (!(await quota(request, reply, `command:${code}`, 240))) return;
      const state = await realtime.navigateSlidev(
        code,
        request.body,
        bearer(request),
      );
      realtime.publish(code, state, "nav");
      return state;
    });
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
          await service.authorizeControl(code, bearer(request));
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
      if (pairingService) await pairingService.revokeAllForSession(code);
      realtime.disconnectPairedSockets(code);
      realtime.publish(code, state, "end");
      return state;
    });

    // --- Secure Remote Pairing (Wave 1 P0) ---
    routes.post("/api/presentations/:code/pair", async (request, reply) => {
      if (!pairingService)
        return reply
          .code(503)
          .send({ message: "Pareamento remoto indisponível" });
      const code = codeOf(request);
      const token = hostTokenOf(request);
      const isHost = token
        ? await service.verifySessionHostToken(code, token)
        : false;
      if (!isHost) await service.authorize(code, token);
      if (!(await quota(request, reply, `pair-issue:${code}`, 20))) return;
      const body = z
        .object({ ttlSeconds: z.number().int().min(30).max(600).optional() })
        .strict()
        .parse(request.body ?? {});
      const workspaceId =
        typeof request.headers["x-workspace-id"] === "string"
          ? request.headers["x-workspace-id"]
          : undefined;
      const issued = await pairingService.issuePairingCode({
        sessionCode: code,
        workspaceId,
        issuerId: request.auth?.userId,
        ttlSeconds: body.ttlSeconds,
      });
      return reply.code(201).send(issued);
    });

    routes.post(
      "/api/presentations/:code/pair/exchange",
      async (request, reply) => {
        if (!pairingService)
          return reply
            .code(503)
            .send({ message: "Pareamento remoto indisponível" });
        const code = codeOf(request);
        if (!(await quota(request, reply, `pair-exchange:${code}`, 15))) return;
        const body = z
          .object({ pairingCode: z.string().min(6).max(64) })
          .strict()
          .parse(request.body);
        // Verify session exists and is still active before issuing a credential
        const publicState = await service.publicState(code);
        if (!publicState.isPresenting)
          return reply.code(410).send({ message: "Sessão encerrada" });
        const exchanged = await pairingService.exchangePairingCode({
          sessionCode: code,
          pairingCode: body.pairingCode,
        });
        if (!exchanged)
          return reply.code(401).send({
            message: "Código de pareamento inválido, expirado ou já utilizado",
          });
        return reply.code(200).send(exchanged);
      },
    );

    routes.post(
      "/api/presentations/:code/pair/revoke",
      async (request, reply) => {
        if (!pairingService)
          return reply
            .code(503)
            .send({ message: "Pareamento remoto indisponível" });
        const code = codeOf(request);
        const token = hostTokenOf(request);
        const isHost = token
          ? await service.verifySessionHostToken(code, token)
          : false;
        if (!isHost) await service.authorize(code, token);
        const body = z
          .object({ remoteToken: z.string().optional() })
          .strict()
          .parse(request.body ?? {});
        if (body.remoteToken) {
          await pairingService.revokeToken(code, body.remoteToken);
          realtime.disconnectPairedSockets(code, body.remoteToken);
        } else {
          await pairingService.revokeAllForSession(code);
          realtime.disconnectPairedSockets(code);
        }
        return reply.code(200).send({ revoked: true, sessionCode: code });
      },
    );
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

    // --- Talk in Loop Parity: Poll Endpoints ---
    routes.post(
      "/api/presentations/:code/poll/toggle",
      async (request, reply) => {
        const code = codeOf(request);
        const token = bearer(request);
        await service.authorize(code, token);
        if (!(await quota(request, reply, `poll-toggle:${code}`, 60))) return;
        const state = await service.togglePoll(
          code,
          request.body,
          token,
          false,
        );
        realtime.publish(code, state, "poll");
        return { poll: state.poll };
      },
    );

    // Votes only count with a voter id from here, so the per-IP budget below
    // bounds how many voters one client can mint.
    routes.post(
      "/api/presentations/:code/poll/voter",
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await quota(request, reply, `poll-voter:${code}`, 60))) return;
        return service.issuePollVoter(code);
      },
    );

    routes.post(
      "/api/presentations/:code/poll/vote",
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await quota(request, reply, `poll-vote:${code}`, 120))) return;
        const state = await service.votePoll(code, request.body);
        realtime.publish(code, state, "poll");
        return { poll: state.poll };
      },
    );

    // --- Talk in Loop Parity: Screen Share & Slide Mirroring ---
    routes.post("/api/presentations/:code/share", async (request, reply) => {
      const code = codeOf(request);
      await service.authorize(code, bearer(request));
      if (!(await quota(request, reply, `share:${code}`, 60))) return;
      const state = await service.toggleShare(
        code,
        request.body,
        bearer(request),
      );
      realtime.publish(code, state, "share");
      return { share: state.share };
    });

    routes.post("/api/presentations/:code/shot", async (request, reply) => {
      const code = codeOf(request);
      await service.authorize(code, bearer(request));
      if (!(await quota(request, reply, `shot:${code}`, 120))) return;
      const state = await service.saveShot(code, request.body, bearer(request));
      realtime.publish(code, state, "share");
      return { share: state.share };
    });

    routes.get("/api/presentations/:code/tela.jpg", async (request, reply) => {
      const code = codeOf(request);
      if (!(await quota(request, reply, `tela:${code}`, 120))) return;
      const shot = service.getShot(code);
      if (!shot) {
        return reply
          .code(404)
          .send({ message: "Foto do slide não encontrada" });
      }
      return reply
        .header("Content-Type", "image/jpeg")
        .header("Cache-Control", "private, max-age=2")
        .send(shot);
    });

    // --- Talk in Loop Parity: Icebreaker Bot ---
    routes.post("/api/presentations/:code/bot", async (request, reply) => {
      const code = codeOf(request);
      await service.authorize(code, bearer(request));
      if (!(await quota(request, reply, `bot:${code}`, 60))) return;
      const state = await service.toggleBot(
        code,
        request.body,
        bearer(request),
      );
      realtime.publish(code, state, "bot");
      return { bot: state.bot };
    });

    // --- Talk in Loop Parity: Metrics & Reporting ---
    const authorizeMetrics = async (
      code: string,
      request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<boolean> => {
      if (request.auth && !request.auth.mustChangePassword) return true;
      const token = hostTokenOf(request);
      if (token) {
        // Verify against the session's hostTokenHash (not the deck's),
        // since the metrics endpoint is accessed with the session's bearer token.
        if (await service.verifySessionHostToken(code, token)) return true;
        // Fall back to deck-level authorization.
        try {
          await service.authorize(code, token);
          return true;
        } catch {
          void reply.header("WWW-Authenticate", "Bearer").code(401).send({
            error:
              "Valid authenticated session or presentation host bearer token required",
            code: "METRICS_AUTH_REQUIRED",
          });
          return false;
        }
      }
      void reply.header("WWW-Authenticate", "Bearer").code(401).send({
        error:
          "Valid authenticated session or presentation host bearer token required",
        code: "METRICS_AUTH_REQUIRED",
      });
      return false;
    };

    routes.get(
      "/api/presentations/:code/metrics",
      { config: { rateLimit: false } },
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await authorizeMetrics(code, request, reply))) return;
        return service.getMetrics(code);
      },
    );

    routes.get(
      "/api/presentations/:code/metrics.json",
      { config: { rateLimit: false } },
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await authorizeMetrics(code, request, reply))) return;
        const metrics = await service.getMetrics(code);
        reply
          .header("Content-Type", "application/json")
          .header(
            "Content-Disposition",
            `attachment; filename="metricas-${code}-${new Date().toISOString().slice(0, 10)}.json"`,
          )
          .send(metrics);
      },
    );

    routes.post(
      "/api/presentations/:code/metrics/reset",
      async (request, reply) => {
        const code = codeOf(request);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `metrics-reset:${code}`, 10))) return;
        return reply.send(await service.resetMetrics(code, bearer(request)));
      },
    );

    // --- Live Q&A (Perguntas ao Vivo) Routes ---
    routes.post("/api/presentations/:code/qa/open", async (request, reply) => {
      const code = codeOf(request);
      await service.authorize(code, bearer(request));
      if (!(await quota(request, reply, `qa-open:${code}`, 30))) return;
      const state = await service.openQa(code, request.body, bearer(request));
      realtime.publish(code, state, "qa");
      return state;
    });

    routes.post(
      "/api/presentations/:code/qa/submissions",
      async (request, reply) => {
        const code = codeOf(request);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-submissions:${code}`, 60)))
          return;
        const state = await service.toggleQaSubmissions(
          code,
          request.body,
          bearer(request),
        );
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post(
      "/api/presentations/:code/qa/questions",
      async (request, reply) => {
        const code = codeOf(request);
        if (!(await quota(request, reply, `qa-submit:${code}`, 60))) return;
        const state = await service.submitQuestion(code, request.body);
        realtime.publish(code, state, "qa");
        return service.publicState(code);
      },
    );

    routes.post(
      "/api/presentations/:code/qa/questions/:id/publish",
      async (request, reply) => {
        const code = codeOf(request);
        const { id } = z
          .object({ id: z.string().min(1) })
          .parse(request.params);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-action:${code}`, 120))) return;
        const state = await service.publishQuestion(code, id, bearer(request));
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post(
      "/api/presentations/:code/qa/questions/:id/highlight",
      async (request, reply) => {
        const code = codeOf(request);
        const { id } = z
          .object({ id: z.string().min(1) })
          .parse(request.params);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-action:${code}`, 120))) return;
        const state = await service.highlightQuestion(
          code,
          id,
          bearer(request),
        );
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post(
      "/api/presentations/:code/qa/questions/:id/answer",
      async (request, reply) => {
        const code = codeOf(request);
        const { id } = z
          .object({ id: z.string().min(1) })
          .parse(request.params);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-action:${code}`, 120))) return;
        const state = await service.answerQuestion(code, id, bearer(request));
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post(
      "/api/presentations/:code/qa/questions/:id/dismiss",
      async (request, reply) => {
        const code = codeOf(request);
        const { id } = z
          .object({ id: z.string().min(1) })
          .parse(request.params);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-action:${code}`, 120))) return;
        const state = await service.dismissQuestion(code, id, bearer(request));
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post(
      "/api/presentations/:code/qa/visibility",
      async (request, reply) => {
        const code = codeOf(request);
        await service.authorize(code, bearer(request));
        if (!(await quota(request, reply, `qa-vis:${code}`, 60))) return;
        const state = await service.setQaVisibility(
          code,
          request.body,
          bearer(request),
        );
        realtime.publish(code, state, "qa");
        return state;
      },
    );

    routes.post("/api/presentations/:code/qa/react", async (request, reply) => {
      const code = codeOf(request);
      if (!(await quota(request, reply, `qa-react:${code}`, 120))) return;
      const state = await service.reactQa(code, request.body);
      const body = request.body as any;
      realtime.qaReaction(code, {
        questionId: body.questionId,
        emoji: body.emoji,
      });
      return state;
    });

    routes.post("/api/presentations/:code/qa/close", async (request, reply) => {
      const code = codeOf(request);
      await service.authorize(code, bearer(request));
      if (!(await quota(request, reply, `qa-close:${code}`, 30))) return;
      const state = await service.closeQa(code, bearer(request));
      realtime.publish(code, state, "qa");
      return state;
    });
  });
}
