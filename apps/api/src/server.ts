import fastify, { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import { CreateSessionInputSchema, SessionSchema } from "@meetstack/contracts";
import {
  defaultModuleRegistry,
  ModuleNotFoundError,
  ModuleRegistry,
  SessionService,
  InMemorySessionStore,
  type SessionStore,
} from "@meetstack/core";
import {
  RedisCache,
  InMemoryPresentationRepository,
  type S3StorageAdapter,
  InMemoryStorageFileRepository,
  type StorageFileRepository,
  PublicUrlResolver,
} from "@meetstack/core/server";
import { LivePresentationService } from "@meetstack/module-live-presentations/server";
import {
  InMemoryLiveRaffleRepository,
  LiveRaffleService,
} from "@meetstack/module-live-raffle/server";
import { CriticalRateLimiter } from "./critical-rate-limiter.js";
import { attachRealtime, attachPresentationRealtime } from "./realtime.js";
import { registerPresentationRoutes } from "./presentation-routes.js";
import { registerRaffleRoutes } from "./raffle-routes.js";
import { registerStorageRoutes } from "./storage-routes.js";
import { registerSessionEndpointRoutes } from "./session-endpoint-routes.js";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";

export interface ServerOptions {
  registry?: ModuleRegistry;
  sessionService?: SessionService;
  corsOrigin?: string | boolean;
  dbHealthCheck?: () => Promise<boolean>;
  sessionStore?: SessionStore;
  raffleService?: LiveRaffleService;
  presentationService?: LivePresentationService;
  cache?: RedisCache;
  storage?: S3StorageAdapter;
  storageRepository?: StorageFileRepository;
  redisHealthCheck?: () => Promise<boolean>;
  publicUrlResolver?: PublicUrlResolver;
}

declare module "fastify" {
  interface FastifyInstance {
    storage: S3StorageAdapter | undefined;
  }
}

export function buildServer(options: ServerOptions = {}): FastifyInstance {
  const app = fastify({
    logger: false,
  });
  app.decorate("storage", options.storage);

  const registry = options.registry || defaultModuleRegistry;
  const sessionStore = options.sessionStore ?? new InMemorySessionStore();
  const sessionService =
    options.sessionService || new SessionService(sessionStore);
  const cache = options.cache ?? new RedisCache();
  const raffleService =
    options.raffleService ??
    new LiveRaffleService(
      new InMemoryLiveRaffleRepository(sessionStore),
      cache,
    );
  const limiter = new CriticalRateLimiter(cache);
  const presentationService =
    options.presentationService ??
    new LivePresentationService(
      new InMemoryPresentationRepository(sessionStore),
    );

  registerSessionEndpointRoutes(
    app,
    sessionService,
    options.publicUrlResolver ?? new PublicUrlResolver(),
    limiter,
    raffleService,
    presentationService,
  );
  const io = attachRealtime(
    app,
    raffleService,
    limiter,
    options.corsOrigin ?? true,
  );
  registerRaffleRoutes(app, raffleService, limiter, io);
  registerPresentationRoutes(
    app,
    presentationService,
    limiter,
    attachPresentationRealtime(app, io, presentationService, limiter),
  );
  registerStorageRoutes(app, {
    storage: options.storage,
    repository:
      options.storageRepository ?? new InMemoryStorageFileRepository(),
    presentations: presentationService,
    raffle: raffleService,
    limiter,
  });
  app.addHook("onClose", async () => {
    cache.close();
    options.storage?.close();
  });

  // Register standard modules if not already present
  if (!registry.has(livePresentationsManifest.id)) {
    registry.register(livePresentationsManifest);
  }
  if (!registry.has(liveRaffleManifest.id)) {
    registry.register(liveRaffleManifest);
  }

  // Security & Middleware
  app.register(helmet, {
    contentSecurityPolicy: false,
  });

  app.register(cors, {
    origin: options.corsOrigin ?? true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });

  // Healthcheck Route
  app.get("/health", async () => {
    let databaseStatus = "in-memory";
    if (options.dbHealthCheck) {
      const isHealthy = await options.dbHealthCheck().catch(() => false);
      databaseStatus = isHealthy ? "healthy" : "unavailable";
    }

    const redisStatus = options.redisHealthCheck
      ? await options
          .redisHealthCheck()
          .then((healthy) => (healthy ? "healthy" : "unavailable"))
          .catch(() => "unavailable")
      : "in-memory";
    const storageStatus = options.storage
      ? await options.storage
          .ensureBucket()
          .then(() => "healthy")
          .catch(() => "unavailable")
      : "off";
    return {
      status: [databaseStatus, redisStatus, storageStatus].includes(
        "unavailable",
      )
        ? "degraded"
        : "ok",
      service: "meetstack-api",
      version: "0.1.0",
      database: databaseStatus,
      redis: redisStatus,
      storage: storageStatus,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  });

  // Tools Catalog Endpoints
  app.get("/api/tools", async () => {
    const tools = registry.list();
    return {
      total: tools.length,
      tools,
    };
  });

  app.get<{ Params: { id: string } }>(
    "/api/tools/:id",
    async (request, reply) => {
      const { id } = request.params;
      try {
        const tool = registry.getOrThrow(id);
        return tool;
      } catch (err) {
        if (err instanceof ModuleNotFoundError) {
          return reply.status(404).send({
            error: "Not Found",
            message: err.message,
            code: err.code,
          });
        }
        throw err;
      }
    },
  );

  // Session Management Endpoints
  app.post("/api/sessions", async (request, reply) => {
    const parseResult = CreateSessionInputSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: "Bad Request",
        message: "Invalid session input",
        details: parseResult.error.format(),
      });
    }

    const { toolId } = parseResult.data;
    if (!registry.has(toolId)) {
      return reply.status(400).send({
        error: "Bad Request",
        message: `Cannot create session: tool "${toolId}" is not registered in the catalog.`,
        code: "UNREGISTERED_TOOL",
      });
    }

    const session = await sessionService.createSession(parseResult.data);
    return reply.status(201).send(session);
  });

  // Cloudflare Tunnel & Endpoint Status
  app.get("/api/tunnel", async () => {
    const resolver = options.publicUrlResolver ?? new PublicUrlResolver();
    const info = resolver.getEndpointInfo("------");
    return {
      enabled: info.mode !== "off",
      mode: info.mode,
      isPublic: info.isPublic,
      isLan: info.isLan,
      tunnelUrl: info.url ? info.url.replace(/\/session\/------$/, "") : null,
      message: info.message,
    };
  });

  app.get<{ Params: { code: string } }>(
    "/api/sessions/:code",
    async (request, reply) => {
      const parsed = SessionSchema.shape.publicCode.safeParse(
        request.params.code.trim().toUpperCase(),
      );
      if (!parsed.success)
        return reply.code(400).send({ message: "Código de sessão inválido" });
      const code = parsed.data;
      let session = await sessionService.getSessionByPublicCode(code);

      // If not in sessionService, check raffleService or presentationService
      if (!session) {
        try {
          const rSnap = await raffleService.publicState(code);
          if (rSnap && rSnap.code) {
            return {
              id: rSnap.id || code,
              publicCode: code,
              toolId: "raffle",
              status: rSnap.state === "completed" ? "completed" : "active",
              createdAt: new Date().toISOString(),
            };
          }
        } catch {
          /* ignore */
        }

        try {
          const pSnap = await presentationService.publicState(code);
          if (pSnap && pSnap.code) {
            return {
              id: code,
              publicCode: code,
              toolId: "live-presentations",
              status: "active",
              createdAt: new Date().toISOString(),
            };
          }
        } catch {
          /* ignore */
        }

        return reply.status(404).send({
          error: "Not Found",
          message: `Session with code "${code}" was not found or has expired.`,
          code: "SESSION_NOT_FOUND",
        });
      }

      return {
        id: session.id,
        publicCode: session.publicCode,
        toolId:
          session.toolId === "live-raffle" || session.toolId === "sorteio"
            ? "raffle"
            : session.toolId,
        status: session.status,
        createdAt: session.createdAt,
      };
    },
  );

  return app;
}
