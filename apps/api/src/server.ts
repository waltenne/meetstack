import fastify, { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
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
  FeatureAccessService,
  SettingsService,
  ModuleSettingsService,
} from "@meetstack/core/server";
import { LivePresentationService } from "@meetstack/module-live-presentations/server";
import {
  LiveRaffleService,
  InMemoryLiveRaffleRepository,
} from "@meetstack/module-live-raffle/server";
import { CriticalRateLimiter } from "./critical-rate-limiter.js";
import {
  attachRealtime,
  attachPresentationRealtime,
  attachQuizRealtime,
  attachWordCloudRealtime,
} from "./realtime.js";
import { registerPresentationRoutes } from "./presentation-routes.js";
import { registerPresentationImportRoutes } from "./presentation-import-routes.js";
import type { DocumentConverter } from "@meetstack/module-live-presentations/server";
import { registerRaffleRoutes } from "./raffle-routes.js";
import { registerRaffleProtocolRoutes } from "./raffle-protocol-routes.js";
import { registerStorageRoutes } from "./storage-routes.js";
import { registerSessionEndpointRoutes } from "./session-endpoint-routes.js";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";
import { liveInteractionsManifest } from "@meetstack/module-live-interactions/manifest";
import {
  LiveInteractionService,
  QuizManagementService,
  QuizSessionService,
  WordCloudService,
} from "@meetstack/module-live-interactions/server";
import { registerInteractionRoutes } from "./interaction-routes.js";
import { registerQuizRoutes } from "./quiz-routes.js";
import { registerWordCloudRoutes } from "./word-cloud-routes.js";
import { crmManifest } from "@meetstack/module-crm/manifest";
import { CrmService } from "@meetstack/module-crm/server";
import { registerCrmRoutes } from "./crm-routes.js";
import { mascotRacerManifest } from "@meetstack/module-mascot-racer/manifest";
import { MascotRacerService } from "@meetstack/module-mascot-racer/server";
import { registerMascotRacerRoutes } from "./mascot-racer-routes.js";
import { registerGlobalFeatureApiGuard } from "./feature-guard.js";
import { registerFeatureRoutes } from "./feature-routes.js";
import { registerSettingsRoutes } from "./settings-routes.js";
import { registerModuleSettingsRoutes } from "./module-settings-routes.js";

export interface ServerOptions {
  registry?: ModuleRegistry;
  sessionService?: SessionService;
  featureAccessService?: FeatureAccessService;
  corsOrigin?: string | boolean;
  dbHealthCheck?: () => Promise<boolean>;
  sessionStore?: SessionStore;
  presentationService?: LivePresentationService;
  documentConverter?: DocumentConverter;
  cache?: RedisCache;
  storage?: S3StorageAdapter;
  storageRepository?: StorageFileRepository;
  redisHealthCheck?: () => Promise<boolean>;
  publicUrlResolver?: PublicUrlResolver;
  settingsService?: SettingsService;
  moduleSettingsService?: ModuleSettingsService;
  raffleService?: LiveRaffleService;
  // Note: if raffleService not provided, it's auto-created in the build function
}

declare module "fastify" {
  interface FastifyInstance {
    storage: S3StorageAdapter | undefined;
    featureAccess: FeatureAccessService;
    moduleSettings: ModuleSettingsService;
    raffle: LiveRaffleService;
  }
}

export function buildServer(options: ServerOptions = {}): FastifyInstance {
  const app = fastify({
    logger: false,
  });
  app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX || 1000),
    timeWindow: "1 minute",
  });
  app.decorate("storage", options.storage);

  const featureAccess =
    options.featureAccessService ??
    new FeatureAccessService({
      persistencePath: process.env.VITEST
        ? null
        : process.env.MEETSTACK_FEATURES_STORE ||
          "/tmp/meetstack-data/features-state.json",
    });
  app.decorate("featureAccess", featureAccess);
  registerGlobalFeatureApiGuard(app, featureAccess);
  registerFeatureRoutes(app, featureAccess);
  const moduleSettings =
    options.moduleSettingsService ??
    new ModuleSettingsService(
      process.env.VITEST
        ? null
        : process.env.MEETSTACK_MODULE_SETTINGS_STORE ||
            "/tmp/meetstack-data/module-settings.json",
    );
  app.decorate("moduleSettings", moduleSettings);
  registerModuleSettingsRoutes(app, moduleSettings);

  const settingsService =
    options.settingsService ??
    new SettingsService({
      persistencePath: process.env.VITEST
        ? null
        : process.env.MEETSTACK_SETTINGS_STORE ||
          "/tmp/meetstack-data/settings-state.json",
    });
  registerSettingsRoutes(app, {
    settingsService,
    featureAccess,
    dbHealthCheck: options.dbHealthCheck,
    redisHealthCheck: options.redisHealthCheck,
    storage: options.storage,
  });

  const registry = options.registry || defaultModuleRegistry;
  const sessionStore = options.sessionStore ?? new InMemorySessionStore();
  const sessionService =
    options.sessionService || new SessionService(sessionStore);
  const cache = options.cache ?? new RedisCache();
  const limiter = new CriticalRateLimiter(cache);
  const presentationService =
    options.presentationService ??
    new LivePresentationService(
      new InMemoryPresentationRepository(sessionStore),
    );
  const raffleService =
    options.raffleService ??
    new LiveRaffleService(
      new InMemoryLiveRaffleRepository(sessionStore),
      cache,
    );
  app.decorate("raffle", raffleService);

  registerSessionEndpointRoutes(
    app,
    sessionService,
    options.publicUrlResolver ?? new PublicUrlResolver(),
    limiter,
    presentationService,
  );
  const io = attachRealtime(
    app,
    limiter,
    options.corsOrigin ?? true,
    featureAccess,
    raffleService,
  );
  registerRaffleRoutes(app, raffleService, limiter, io);
  registerRaffleProtocolRoutes(app, raffleService, limiter);
  registerPresentationRoutes(
    app,
    presentationService,
    limiter,
    attachPresentationRealtime(
      app,
      io,
      presentationService,
      limiter,
      featureAccess,
    ),
    moduleSettings,
  );
  registerPresentationImportRoutes(
    app,
    presentationService,
    limiter,
    options.storage,
    options.documentConverter,
    moduleSettings,
  );
  registerStorageRoutes(app, {
    storage: options.storage,
    repository:
      options.storageRepository ?? new InMemoryStorageFileRepository(),
    presentations: presentationService,
    limiter,
    raffle: raffleService,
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
  if (!registry.has(mascotRacerManifest.id)) {
    registry.register(mascotRacerManifest);
  }
  const racerStoragePath = process.env.VITEST
    ? undefined
    : process.env.MEETSTACK_RACER_STORE ||
      "/tmp/meetstack-data/mascot-racer.json";
  const mascotRacerService = new MascotRacerService(
    racerStoragePath,
    raffleService,
  );
  registerMascotRacerRoutes(app, mascotRacerService, limiter);
  if (!registry.has(liveInteractionsManifest.id)) {
    registry.register(liveInteractionsManifest);
  }
  registerInteractionRoutes(app, new LiveInteractionService());
  const quizStoragePath = process.env.VITEST
    ? undefined
    : process.env.MEETSTACK_QUIZ_STORE || "/tmp/meetstack-data/quizzes.json";
  const quizSessionsStoragePath = process.env.VITEST
    ? undefined
    : process.env.MEETSTACK_QUIZ_SESSIONS_STORE ||
      "/tmp/meetstack-data/quiz-sessions.json";
  const quizManagement = new QuizManagementService(
    undefined,
    undefined,
    quizStoragePath,
  );
  const quizSession = new QuizSessionService(
    quizManagement,
    undefined,
    quizSessionsStoragePath,
  );
  attachQuizRealtime(io, quizSession, limiter, featureAccess);
  registerQuizRoutes(app, quizManagement, quizSession);
  const wcStoragePath = process.env.VITEST
    ? undefined
    : process.env.MEETSTACK_WC_STORE || "/tmp/meetstack-data/word-clouds.json";
  const wordCloudService = new WordCloudService(undefined, wcStoragePath);
  attachWordCloudRealtime(io, wordCloudService, limiter, featureAccess);
  registerWordCloudRoutes(app, wordCloudService);
  if (!registry.has(crmManifest.id)) {
    registry.register(crmManifest);
  }
  registerCrmRoutes(app, new CrmService());

  // Security & Middleware
  app.register(helmet, {
    contentSecurityPolicy: false,
  });

  app.register(cors, {
    origin: options.corsOrigin ?? true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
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

  // Cloudflare Tunnel & Endpoint Status (with live Quick Tunnel auto-discovery)
  const discoverQuickTunnel = async (resolver: PublicUrlResolver) => {
    const mode = resolver.getMode();
    if (mode !== "quick" && mode !== "auto") return;
    const metricsBase = (
      process.env.TUNNEL_METRICS_URL || "http://tunnel:2000"
    ).replace(/\/+$/, "");
    for (const url of [
      `${metricsBase}/quicktunnel`,
      "http://127.0.0.1:2000/quicktunnel",
    ]) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
        if (!res.ok) continue;
        const data = (await res.json()) as { hostname?: string };
        if (
          typeof data?.hostname === "string" &&
          /^[a-z0-9-]+\.trycloudflare\.com$/i.test(data.hostname.trim())
        ) {
          resolver.setDiscoveredTunnelUrl(`https://${data.hostname.trim()}`);
          return;
        }
      } catch {
        /* try next candidate */
      }
    }
  };

  app.get("/api/tunnel", async () => {
    const resolver = options.publicUrlResolver ?? new PublicUrlResolver();
    let info = resolver.getEndpointInfo("AAAAAA");
    if (!info.url && (info.mode === "quick" || info.mode === "auto")) {
      await discoverQuickTunnel(resolver);
      info = resolver.getEndpointInfo("AAAAAA");
    }
    return {
      enabled: info.mode !== "off",
      mode: info.mode,
      isPublic: info.isPublic,
      isLan: info.isLan,
      tunnelUrl: info.url ? info.url.replace(/\/session\/AAAAAA$/, "") : null,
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
      const session = await sessionService.getSessionByPublicCode(code);

      // If not in sessionService, check raffleService or presentationService
      if (!session) {
        try {
          const rSnap = await raffleService.publicState(code);
          if (rSnap && rSnap.code) {
            return {
              id: rSnap.id || code,
              publicCode: code,
              toolId: "live-raffle",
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
        toolId: session.toolId,
        status: session.status,
        createdAt: session.createdAt,
      };
    },
  );

  return app;
}
