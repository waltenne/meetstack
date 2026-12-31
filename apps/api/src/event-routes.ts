import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  EventBrandingSchema,
  EventSessionBindInputSchema,
  EventSlugSchema,
  type EventBranding,
  type EventEngagementModule,
  type EventPublicProjection,
  type PermissionKey,
} from "@meetstack/contracts";
import {
  EventConflictError,
  EventNotFoundError,
  EventValidationError,
  type AuthorizationService,
  type EventService,
} from "@meetstack/core/server";
import type { LivePresentationService } from "@meetstack/module-live-presentations/server";
import type {
  QuizSessionService,
  WordCloudService,
} from "@meetstack/module-live-interactions/server";
import type { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import type { MascotRacerService } from "@meetstack/module-mascot-racer/server";
import type { Server as SocketIOServer } from "socket.io";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";

const eventIdParamsSchema = z.object({ eventId: z.string().uuid() });
const bindingParamsSchema = z.object({
  eventId: z.string().uuid(),
  bindingId: z.string().uuid(),
});
const channelActiveParamsSchema = z.object({
  eventId: z.string().uuid(),
  channelId: z.string().uuid(),
});
const publicSlugParamsSchema = z.object({ slug: EventSlugSchema });
const listBindingsQuerySchema = z.object({
  channelId: z.string().uuid().optional(),
});
const setActiveActivityBodySchema = z
  .object({
    bindingId: z.string().uuid().nullable(),
    expectedRevision: z.number().int().nonnegative().optional(),
  })
  .strict();

export interface EventSessionValidationResult {
  exists: boolean;
  available: boolean;
  reason?: string;
}

export interface EventSessionResolver {
  validateSession(
    moduleType: EventEngagementModule,
    sessionCode: string,
  ): Promise<EventSessionValidationResult>;
}

const MODULE_BIND_PERMISSIONS: Record<
  EventEngagementModule,
  readonly PermissionKey[]
> = {
  "live-presentations": ["presentations.update", "presentations.operate"],
  "live-quiz": ["quiz.manage", "quiz.operate"],
  "word-cloud": ["wordcloud.manage", "wordcloud.moderate"],
  "live-raffle": ["raffle.manage", "raffle.operate"],
  "mascot-racer": ["racer.manage", "racer.operate"],
};

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function validateBrandingAssetUrl(
  rawUrl: string | undefined,
  fieldName: "logoUrl" | "coverUrl",
): void {
  if (rawUrl === undefined || rawUrl === "") return;
  const trimmed = rawUrl.trim();
  if (hasControlCharacters(trimmed)) {
    throw new EventValidationError(`URL inválida em branding.${fieldName}`);
  }
  if (trimmed.startsWith("/")) {
    if (
      trimmed.startsWith("//") ||
      trimmed.includes("..") ||
      trimmed.includes("\\")
    ) {
      throw new EventValidationError(
        `Caminho relativo inválido em branding.${fieldName}`,
      );
    }
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new EventValidationError(`URL inválida em branding.${fieldName}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new EventValidationError(
      `Protocolo não permitido em branding.${fieldName}`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new EventValidationError(
      `Credenciais embutidas não são permitidas em branding.${fieldName}`,
    );
  }
}

export function assertSafeEventBranding(branding: unknown): void {
  if (branding === undefined || branding === null) return;
  const parsed: EventBranding = EventBrandingSchema.parse(branding);
  validateBrandingAssetUrl(parsed.logoUrl, "logoUrl");
  validateBrandingAssetUrl(parsed.coverUrl, "coverUrl");
}

export function createEventSessionResolver(deps: {
  presentationService: LivePresentationService;
  quizSession: QuizSessionService;
  wordCloudService: WordCloudService;
  raffleService: LiveRaffleService;
  mascotRacerService: MascotRacerService;
}): EventSessionResolver {
  return {
    async validateSession(moduleType, sessionCode) {
      try {
        switch (moduleType) {
          case "live-presentations": {
            const state =
              await deps.presentationService.publicState(sessionCode);
            if (!state) {
              return {
                exists: false,
                available: false,
                reason: "Apresentação não encontrada",
              };
            }
            const status =
              typeof state === "object" && "status" in state
                ? String(state.status).toLowerCase()
                : "active";
            if (
              status === "finished" ||
              status === "ended" ||
              status === "archived"
            ) {
              return {
                exists: true,
                available: false,
                reason: "Apresentação já encerrada",
              };
            }
            return { exists: true, available: true };
          }
          case "live-quiz": {
            const info =
              deps.quizSession.getPublicSessionInfoByCode(sessionCode);
            if (!info) {
              return {
                exists: false,
                available: false,
                reason: "Sessão de quiz não encontrada",
              };
            }
            const status =
              typeof info === "object" && "status" in info
                ? String(info.status).toLowerCase()
                : "active";
            if (
              status === "ended" ||
              status === "finished" ||
              status === "cancelled"
            ) {
              return {
                exists: true,
                available: false,
                reason: "Sessão de quiz já encerrada",
              };
            }
            return { exists: true, available: true };
          }
          case "word-cloud": {
            const info = deps.wordCloudService.getPublicByCode(sessionCode);
            if (!info) {
              return {
                exists: false,
                available: false,
                reason: "Nuvem de palavras não encontrada",
              };
            }
            const status =
              typeof info === "object" && "status" in info
                ? String(info.status).toLowerCase()
                : "active";
            if (
              status === "closed" ||
              status === "finished" ||
              status === "archived" ||
              status === "ended"
            ) {
              return {
                exists: true,
                available: false,
                reason: "Nuvem de palavras já encerrada",
              };
            }
            return { exists: true, available: true };
          }
          case "live-raffle": {
            const state = await deps.raffleService.publicState(sessionCode);
            if (!state) {
              return {
                exists: false,
                available: false,
                reason: "Sorteio não encontrado",
              };
            }
            const status =
              typeof state === "object" && "status" in state
                ? String(state.status).toLowerCase()
                : "open";
            if (
              status === "closed" ||
              status === "finished" ||
              status === "archived"
            ) {
              return {
                exists: true,
                available: false,
                reason: "Sorteio já encerrado",
              };
            }
            return { exists: true, available: true };
          }
          case "mascot-racer": {
            const state =
              await deps.mascotRacerService.getPublicState(sessionCode);
            if (!state) {
              return {
                exists: false,
                available: false,
                reason: "Corrida de mascotes não encontrada",
              };
            }
            const status =
              typeof state === "object" && "status" in state
                ? String(state.status).toLowerCase()
                : "lobby";
            if (status === "finished" || status === "archived") {
              return {
                exists: true,
                available: false,
                reason: "Corrida de mascotes já encerrada",
              };
            }
            return { exists: true, available: true };
          }
        }
      } catch {
        return {
          exists: false,
          available: false,
          reason: "Sessão não encontrada",
        };
      }
    },
  };
}

async function assertOperatorCanBindModule(
  request: FastifyRequest,
  moduleType: EventEngagementModule,
  authorizationService?: AuthorizationService | null,
): Promise<boolean> {
  if (!authorizationService) {
    return true;
  }
  const userId = request.auth?.userId;
  if (!userId) {
    // Fail closed whenever authorizationService is active and no authenticated principal exists.
    return false;
  }
  const requiredAny = MODULE_BIND_PERMISSIONS[moduleType];
  const effective = await authorizationService.getEffectivePermissions(userId);
  return requiredAny.some((perm) => effective.permissions.includes(perm));
}

interface CachedPublicProjection {
  payload: EventPublicProjection;
  etag: string;
  expiresAt: number;
}

const PUBLIC_CACHE_TTL_MS = 2500;
const PUBLIC_CACHE_MAX_ENTRIES = 200;

function computeWeakEtag(payload: EventPublicProjection): string {
  const digest = createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 16);
  return `W/"${digest}"`;
}

export function registerEventRoutes(
  app: FastifyInstance,
  eventService: EventService,
  limiter: CriticalRateLimiter,
  sessionResolver: EventSessionResolver,
  authorizationService?: AuthorizationService | null,
  io?: SocketIOServer,
): void {
  const eventsNs = io ? io.of("/events") : undefined;

  const emitEventUpdated = (
    slug?: string,
    reason?: string,
    projection?: EventPublicProjection | null,
  ) => {
    if (!eventsNs || !slug) return;
    const room = `event:${slug}`;
    eventsNs.to(room).emit("event:updated", {
      slug,
      reason: reason ?? "updated",
      ts: Date.now(),
      ...(projection !== undefined ? { projection } : {}),
    });
    if (reason === "event_archived") {
      eventsNs.in(room).socketsLeave(room);
    }
  };

  if (eventsNs) {
    eventsNs.on("connection", (socket) => {
      socket.on("event:subscribe", async (payload: unknown) => {
        const parsed = publicSlugParamsSchema.safeParse(payload);
        if (!parsed.success) return;
        const slug = parsed.data.slug;
        try {
          const proj = await eventService.getPublicProjectionBySlug(slug);
          if (!proj || proj.status === "draft" || proj.status === "archived") {
            return;
          }
        } catch {
          return;
        }
        // Leave any previous event:* room to enforce 1 event room per socket (anti-abuse + isolation).
        for (const existingRoom of socket.rooms) {
          if (existingRoom.startsWith("event:")) {
            void socket.leave(existingRoom);
          }
        }
        void socket.join(`event:${slug}`);
      });
      socket.on("event:unsubscribe", (payload: unknown) => {
        const parsed = publicSlugParamsSchema.safeParse(payload);
        if (!parsed.success) return;
        void socket.leave(`event:${parsed.data.slug}`);
      });
    });
  }

  app.register(async (routes) => {
    const publicCache = new Map<string, CachedPublicProjection>();
    const inFlightPublic = new Map<
      string,
      Promise<CachedPublicProjection | null>
    >();
    let cacheEpoch = 0;

    const invalidatePublicCache = (
      slug?: string,
      reason?: string,
      projection?: EventPublicProjection | null,
    ) => {
      cacheEpoch += 1;
      if (slug) {
        publicCache.delete(slug);
        emitEventUpdated(slug, reason, projection);
      } else {
        for (const cachedSlug of publicCache.keys()) {
          emitEventUpdated(cachedSlug, reason);
        }
        publicCache.clear();
      }
    };

    routes.addHook("onRequest", async (_request, reply) => {
      reply.header("Cache-Control", "no-store");
    });

    routes.setErrorHandler((error, _request, reply) => {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          code: "INVALID_INPUT",
          message: "Dados inválidos",
          issues: error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        });
      }
      if (error instanceof EventValidationError) {
        return reply.status(400).send({
          code: "EVENT_VALIDATION_ERROR",
          message: error.message,
        });
      }
      if (error instanceof EventNotFoundError) {
        return reply.status(404).send({
          code: "EVENT_NOT_FOUND",
          message: error.message,
        });
      }
      if (error instanceof EventConflictError) {
        return reply.status(409).send({
          code: "EVENT_CONFLICT",
          message: error.message,
        });
      }
      return reply.status(500).send({
        code: "EVENT_INTERNAL_ERROR",
        message: "Erro interno ao processar operação de evento",
      });
    });

    // Public Hub projection by slug (NAT-resilient cached audience endpoint with ETag/304)
    routes.get("/api/events/public/:slug", async (request, reply) => {
      const { slug } = publicSlugParamsSchema.parse(request.params);
      const quota = await limiter.consume(
        `event:public:${slug}:${request.ip}`,
        1200,
        60,
      );
      if (!quota.allowed) {
        return reply
          .header("Retry-After", quota.retryAfterSeconds)
          .status(429)
          .send({
            code: "RATE_LIMITED",
            message: "Muitas requisições. Tente novamente em instantes.",
          });
      }

      const now = Date.now();
      let entry = publicCache.get(slug);
      if (!entry || entry.expiresAt <= now) {
        let pending = inFlightPublic.get(slug);
        if (!pending) {
          const fetchEpoch = cacheEpoch;
          pending = (async (): Promise<CachedPublicProjection | null> => {
            const projection =
              await eventService.getPublicProjectionBySlug(slug);
            if (
              !projection ||
              projection.status === "draft" ||
              projection.status === "archived"
            ) {
              return null;
            }
            const sanitizedChannels = await Promise.all(
              projection.channels.map(async (channel) => {
                if (!channel.activeActivity) return channel;
                const status = await sessionResolver.validateSession(
                  channel.activeActivity.moduleType,
                  channel.activeActivity.sessionCode,
                );
                if (!status.exists || !status.available) {
                  return { ...channel, activeActivity: null };
                }
                return channel;
              }),
            );
            const payload: EventPublicProjection = {
              ...projection,
              channels: sanitizedChannels,
            };
            const cached: CachedPublicProjection = {
              payload,
              etag: computeWeakEtag(payload),
              expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
            };
            if (fetchEpoch === cacheEpoch) {
              if (publicCache.size >= PUBLIC_CACHE_MAX_ENTRIES) {
                const oldestKey = publicCache.keys().next().value;
                if (oldestKey) publicCache.delete(oldestKey);
              }
              publicCache.set(slug, cached);
            }
            return cached;
          })().finally(() => {
            inFlightPublic.delete(slug);
          });
          inFlightPublic.set(slug, pending);
        }
        const resolved = await pending;
        if (!resolved) {
          return reply.status(404).send({
            code: "EVENT_NOT_FOUND",
            message: "Evento não encontrado",
          });
        }
        entry = resolved;
      }

      reply.header("ETag", entry.etag);
      reply.header("Cache-Control", "no-cache");
      if (request.headers["if-none-match"] === entry.etag) {
        return reply.status(304).send();
      }
      return reply.status(200).send(entry.payload);
    });

    // Admin/Operator CRUD
    routes.post("/api/events", async (request, reply) => {
      const body = request.body as Record<string, unknown> | undefined;
      if (body && typeof body === "object" && "branding" in body) {
        assertSafeEventBranding(body.branding);
      }
      const result = await eventService.createEvent(request.body);
      return reply.status(201).send(result);
    });

    routes.get("/api/events", async (_request, reply) => {
      const events = await eventService.listEvents();
      return reply.status(200).send({ events });
    });

    routes.get("/api/events/:eventId", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const [event, channels, bindings] = await Promise.all([
        eventService.getEventById(eventId),
        eventService.listChannels(eventId),
        eventService.listBindings(eventId),
      ]);
      return reply.status(200).send({ event, channels, bindings });
    });

    routes.patch("/api/events/:eventId", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const body = request.body as Record<string, unknown> | undefined;
      if (body && typeof body === "object" && "branding" in body) {
        assertSafeEventBranding(body.branding);
      }
      const event = await eventService.updateEvent(eventId, request.body);
      invalidatePublicCache(
        event.slug,
        event.status === "archived" ? "event_archived" : "event_updated",
      );
      return reply.status(200).send({ event });
    });

    // Channels
    routes.post("/api/events/:eventId/channels", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const channel = await eventService.createChannel(eventId, request.body);
      invalidatePublicCache();
      return reply.status(201).send({ channel });
    });

    routes.get("/api/events/:eventId/channels", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const channels = await eventService.listChannels(eventId);
      return reply.status(200).send({ channels });
    });

    // Session Bindings
    routes.post("/api/events/:eventId/bindings", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const parsedBody = EventSessionBindInputSchema.parse(request.body);
      const allowed = await assertOperatorCanBindModule(
        request,
        parsedBody.moduleType,
        authorizationService,
      );
      if (!allowed) {
        return reply.status(403).send({
          code: "FORBIDDEN",
          message: "Sem permissão para vincular sessões deste módulo ao evento",
        });
      }
      const validation = await sessionResolver.validateSession(
        parsedBody.moduleType,
        parsedBody.sessionCode,
      );
      if (!validation.exists) {
        return reply.status(404).send({
          code: "SESSION_NOT_FOUND",
          message: validation.reason ?? "Sessão não encontrada",
        });
      }
      if (!validation.available) {
        return reply.status(409).send({
          code: "SESSION_UNAVAILABLE",
          message:
            validation.reason ??
            "Sessão indisponível ou já encerrada para vínculo",
        });
      }
      const binding = await eventService.bindSession(eventId, parsedBody);
      invalidatePublicCache();
      return reply.status(201).send({ binding });
    });

    routes.get("/api/events/:eventId/bindings", async (request, reply) => {
      const { eventId } = eventIdParamsSchema.parse(request.params);
      const { channelId } = listBindingsQuerySchema.parse(request.query);
      const bindings = await eventService.listBindings(eventId, channelId);
      return reply.status(200).send({ bindings });
    });

    routes.delete(
      "/api/events/:eventId/bindings/:bindingId",
      async (request, reply) => {
        const { eventId, bindingId } = bindingParamsSchema.parse(
          request.params,
        );
        await eventService.unbindSession(eventId, bindingId);
        invalidatePublicCache();
        return reply.status(204).send();
      },
    );

    // Active Activity (Optimistic Concurrency via channel.revision)
    routes.put(
      "/api/events/:eventId/channels/:channelId/active",
      async (request, reply) => {
        const { eventId, channelId } = channelActiveParamsSchema.parse(
          request.params,
        );
        const { bindingId, expectedRevision } =
          setActiveActivityBodySchema.parse(request.body);

        if (bindingId !== null) {
          const bindings = await eventService.listBindings(eventId, channelId);
          const target = bindings.find((b) => b.id === bindingId);
          if (target) {
            const validation = await sessionResolver.validateSession(
              target.moduleType,
              target.sessionCode,
            );
            if (!validation.exists || !validation.available) {
              return reply.status(409).send({
                code: "SESSION_UNAVAILABLE",
                message:
                  validation.reason ??
                  "A sessão vinculada não está mais disponível para ativação",
              });
            }
          }
        }

        const channel = await eventService.setActiveActivity({
          eventId,
          channelId,
          bindingId,
          expectedRevision,
        });
        const ev = await eventService.getEventById(eventId);
        let inlineProjection: EventPublicProjection | null = null;
        if (ev.status !== "draft" && ev.status !== "archived") {
          inlineProjection = await eventService
            .getPublicProjectionBySlug(ev.slug)
            .catch(() => null);
        }
        invalidatePublicCache(
          ev.slug,
          "active_activity_changed",
          inlineProjection,
        );
        return reply.status(200).send({ channel });
      },
    );
  });
}
