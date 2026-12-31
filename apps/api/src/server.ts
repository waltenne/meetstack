import { randomUUID } from "node:crypto";
import { monitorEventLoopDelay } from "node:perf_hooks";
import fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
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
  IdentityService,
  InMemoryIdentityRepository,
  InMemoryRbacRepository,
  AuthorizationService,
  RbacService,
  type RbacRepository,
  BackgroundJobEngine,
  InMemoryBackgroundJobRepository,
  InMemoryConversionCacheRepository,
  StorageLifecycleManager,
  EventService,
  InMemoryEventRepository,
} from "@meetstack/core/server";
import {
  LivePresentationService,
  SandboxedDocumentConverter,
  type DocumentConverter,
} from "@meetstack/module-live-presentations/server";
import {
  LiveRaffleService,
  InMemoryLiveRaffleRepository,
} from "@meetstack/module-live-raffle/server";
import { CriticalRateLimiter } from "./critical-rate-limiter.js";
import { APP_VERSION } from "./version.js";
import {
  attachRealtime,
  attachPresentationRealtime,
  attachQuizRealtime,
  attachWordCloudRealtime,
  getRealtimeStats,
} from "./realtime.js";
import { registerPresentationRoutes } from "./presentation-routes.js";
import { PresentationPairingService } from "./presentation-pairing-service.js";
import { registerPresentationImportRoutes } from "./presentation-import-routes.js";
import { registerJobRoutes, attachJobRealtime } from "./job-routes.js";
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
import { isHttpsRequest, registerAuthSessionHook } from "./auth-middleware.js";
import { registerAuthRoutes } from "./auth-routes.js";
import { registerGlobalAuthorizationGuard } from "./authorization-middleware.js";
import { registerRbacRoutes } from "./rbac-routes.js";
import {
  createEventSessionResolver,
  registerEventRoutes,
} from "./event-routes.js";

export interface ServerOptions {
  registry?: ModuleRegistry;
  sessionService?: SessionService;
  featureAccessService?: FeatureAccessService;
  corsOrigin?: string | boolean;
  dbHealthCheck?: () => Promise<boolean>;
  getDbPoolStats?: () => {
    totalCount: number;
    idleCount: number;
    waitingCount: number;
    poolErrors: number;
  };
  sessionStore?: SessionStore;
  presentationService?: LivePresentationService;
  documentConverter?: DocumentConverter;
  cache?: RedisCache;
  storage?: S3StorageAdapter;
  storageRepository?: StorageFileRepository;
  jobRepository?: import("@meetstack/core/server").BackgroundJobRepository;
  conversionCacheRepository?: import("@meetstack/core/server").ConversionCacheRepository;
  redisHealthCheck?: () => Promise<boolean>;
  publicUrlResolver?: PublicUrlResolver;
  settingsService?: SettingsService;
  moduleSettingsService?: ModuleSettingsService;
  raffleService?: LiveRaffleService;
  identityService?: IdentityService | null;
  rbacRepository?: RbacRepository | null;
  authorizationService?: AuthorizationService | null;
  rbacService?: RbacService | null;
  identityRepo?: import("@meetstack/core/server").IdentityRepository;
  eventService?: EventService;
  // Note: if raffleService not provided, it's auto-created in the build function
}

declare module "fastify" {
  interface FastifyInstance {
    storage: S3StorageAdapter | undefined;
    featureAccess: FeatureAccessService;
    moduleSettings: ModuleSettingsService;
    raffle: LiveRaffleService;
    authorization: AuthorizationService | undefined;
    rbac: RbacService | undefined;
  }
}

export const LOGGER_REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-host-token']",
  "res.headers['set-cookie']",
  "*.password",
  "*.token",
  "*.hostToken",
  "*.adminToken",
  "*.secret",
  "*.secretAccessKey",
  "*.S3_SECRET_ACCESS_KEY",
  "*.DATABASE_URL",
  "*.REDIS_URL",
] as const;

const SLIDEV_RUNTIME_CAPABILITY_URL_RE =
  /(\/api\/presentations\/decks\/[^/]+\/runtime\/)([^/?#]+)/g;

export function redactSlidevRuntimeUrl(url?: string): string | undefined {
  if (typeof url !== "string") return url;
  return url.replace(SLIDEV_RUNTIME_CAPABILITY_URL_RE, "$1[REDACTED]");
}

export const FASTIFY_LOGGER_SERIALIZERS = {
  req(req: FastifyRequest) {
    const version = req.headers?.["accept-version"];
    return {
      method: req.method,
      url: redactSlidevRuntimeUrl(req.url),
      version: typeof version === "string" ? version : undefined,
      host: req.host,
      remoteAddress: req.ip,
      remotePort: req.socket ? req.socket.remotePort : undefined,
    };
  },
};

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
];

function extractOrigin(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    return new URL(raw).origin;
  } catch {
    return undefined;
  }
}

export function buildCorsOriginAllowlist(
  corsOrigin?: string | boolean,
  publicUrlResolver?: PublicUrlResolver,
): Set<string> | "allow-all" {
  if (corsOrigin === true && process.env.NODE_ENV !== "production") {
    return "allow-all";
  }
  const allowed = new Set<string>();
  const rawList =
    typeof corsOrigin === "string" && corsOrigin.trim().length > 0
      ? corsOrigin
      : DEFAULT_CORS_ORIGINS.join(",");
  for (const entry of rawList.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmed === "*") {
      // Wildcard only allowed if explicitly set outside production
      if (process.env.NODE_ENV !== "production") {
        return "allow-all";
      }
      continue;
    }
    const parsed = extractOrigin(trimmed);
    if (parsed) allowed.add(parsed);
  }
  for (const envUrl of [
    process.env.PUBLIC_URL,
    process.env.LAN_URL,
    process.env.TUNNEL_URL,
  ]) {
    const origin = extractOrigin(envUrl);
    if (origin) allowed.add(origin);
  }
  if (publicUrlResolver) {
    try {
      const resolved = publicUrlResolver.resolve("health");
      const origin = extractOrigin(resolved ?? undefined);
      if (origin) allowed.add(origin);
    } catch {
      /* ignore unsafe/unconfigured public URL */
    }
  }
  return allowed;
}

const DEFAULT_TRUST_PROXY = ["127.0.0.1", "::1"];

export function resolveTrustProxy(raw?: string): string[] {
  const value = raw?.trim();
  if (!value) {
    return [...DEFAULT_TRUST_PROXY];
  }
  const entries = value
    .split(",")
    .map((item) => item.trim())
    .filter(
      (item) =>
        item.length > 0 &&
        item !== "*" &&
        item.toLowerCase() !== "true" &&
        item.toLowerCase() !== "false",
    );
  return entries.length > 0 ? entries : [...DEFAULT_TRUST_PROXY];
}

const CORRELATION_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

export function buildServer(options: ServerOptions = {}): FastifyInstance {
  const enableLogger =
    process.env.NODE_ENV !== "test" &&
    !process.env.VITEST &&
    process.env.LOG_LEVEL !== "silent";
  const app = fastify({
    // Module error handlers must be registered in their own plugin scope.
    allowErrorHandlerOverride: false,
    trustProxy: resolveTrustProxy(process.env.TRUST_PROXY),
    keepAliveTimeout: 65_000,
    requestTimeout: 310_000,
    connectionTimeout: 10_000,
    genReqId(req) {
      const incoming =
        req.headers["x-request-id"] ?? req.headers["x-correlation-id"];
      const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
      if (typeof candidate === "string" && CORRELATION_ID_RE.test(candidate)) {
        return candidate;
      }
      return randomUUID();
    },
    logger: enableLogger
      ? {
          level: process.env.LOG_LEVEL || "info",
          redact: {
            paths: [...LOGGER_REDACT_PATHS],
            censor: "[REDACTED]",
          },
          serializers: FASTIFY_LOGGER_SERIALIZERS,
        }
      : false,
  });

  // Ensure Node HTTP headersTimeout > keepAliveTimeout to avoid 502 races behind proxies
  app.server.headersTimeout = 66_000;

  const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
  eventLoopDelay.enable();
  let httpRequestsTotal = 0;
  let httpErrorsTotal = 0;
  let httpRequestsInFlight = 0;
  const httpStatusClasses = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
  const httpDurationsMs: number[] = [];
  const MAX_DURATION_SAMPLES = 512;

  type TrackedRequest = FastifyRequest & {
    _startNs?: bigint;
    _inFlightTracked?: boolean;
  };
  const releaseInFlight = (request: FastifyRequest): void => {
    const tracked = request as TrackedRequest;
    if (tracked._inFlightTracked) {
      tracked._inFlightTracked = false;
      httpRequestsInFlight--;
    }
  };

  app.addHook("onRequest", async (request) => {
    const tracked = request as TrackedRequest;
    if (!tracked._inFlightTracked) {
      tracked._inFlightTracked = true;
      httpRequestsInFlight++;
    }
    tracked._startNs = process.hrtime.bigint();
  });

  app.addHook("onRequestAbort", (request, done) => {
    releaseInFlight(request);
    done();
  });

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("x-request-id", request.id);
    return payload;
  });

  app.addHook("onResponse", async (request, reply) => {
    releaseInFlight(request);
    httpRequestsTotal++;
    const code = reply.statusCode;
    if (code >= 500) {
      httpErrorsTotal++;
      httpStatusClasses["5xx"]++;
    } else if (code >= 400) {
      httpStatusClasses["4xx"]++;
    } else if (code >= 300) {
      httpStatusClasses["3xx"]++;
    } else {
      httpStatusClasses["2xx"]++;
    }
    const startNs = (request as FastifyRequest & { _startNs?: bigint })
      ._startNs;
    if (startNs) {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      if (httpDurationsMs.length >= MAX_DURATION_SAMPLES) {
        httpDurationsMs.shift();
      }
      httpDurationsMs.push(durationMs);
    }
  });

  app.addHook("onClose", async () => {
    eventLoopDelay.disable();
  });
  app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX || 1200),
    timeWindow: "1 minute",
  });
  app.decorate("storage", options.storage);

  const defaultIdentityRepo =
    options.identityService === undefined &&
    process.env.NODE_ENV !== "production"
      ? new InMemoryIdentityRepository()
      : undefined;
  const identityService =
    options.identityService === null
      ? undefined
      : (options.identityService ??
        (defaultIdentityRepo
          ? new IdentityService(defaultIdentityRepo, {
              bootstrapToken: process.env.MEETSTACK_BOOTSTRAP_TOKEN,
              publicBaseUrl: process.env.PUBLIC_URL || process.env.LAN_URL,
            })
          : undefined));
  const resolvedIdentityRepo =
    identityService?.getRepository() ?? defaultIdentityRepo;
  const rbacRepository =
    options.rbacRepository === null
      ? undefined
      : (options.rbacRepository ??
        (process.env.NODE_ENV === "production"
          ? undefined
          : new InMemoryRbacRepository(resolvedIdentityRepo)));
  const authorizationService =
    options.authorizationService === null
      ? undefined
      : (options.authorizationService ??
        (rbacRepository
          ? new AuthorizationService(rbacRepository)
          : undefined));
  const rbacService =
    options.rbacService === null
      ? undefined
      : (options.rbacService ??
        (rbacRepository && resolvedIdentityRepo && authorizationService
          ? new RbacService(
              rbacRepository,
              resolvedIdentityRepo,
              authorizationService,
            )
          : undefined));

  app.decorate("authorization", authorizationService);
  app.decorate("rbac", rbacService);

  const staticCorsAllowlist = buildCorsOriginAllowlist(
    options.corsOrigin,
    options.publicUrlResolver,
  );
  const isCorsOriginAllowed = (origin?: string): boolean => {
    if (!origin) return true;
    if (staticCorsAllowlist === "allow-all") return true;
    if (staticCorsAllowlist.has(origin)) return true;
    if (options.publicUrlResolver) {
      try {
        const currentOrigin = extractOrigin(
          options.publicUrlResolver.resolve("health") ?? undefined,
        );
        if (currentOrigin && currentOrigin === origin) return true;
      } catch {
        /* ignore unsafe/unconfigured public URL */
      }
    }
    return false;
  };

  registerAuthSessionHook(app, identityService);
  registerGlobalAuthorizationGuard(
    app,
    authorizationService,
    isCorsOriginAllowed,
  );
  registerRbacRoutes(app, rbacService, authorizationService);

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
  const cache = options.cache ?? new RedisCache();
  const limiter = new CriticalRateLimiter(cache);
  registerSettingsRoutes(app, {
    settingsService,
    featureAccess,
    dbHealthCheck: options.dbHealthCheck,
    redisHealthCheck: options.redisHealthCheck,
    storage: options.storage,
    limiter,
    identityRepo: options.identityRepo ?? resolvedIdentityRepo,
  });

  const registry = options.registry || defaultModuleRegistry;
  const sessionStore = options.sessionStore ?? new InMemorySessionStore();
  const sessionService =
    options.sessionService || new SessionService(sessionStore);
  const pairingService = new PresentationPairingService(cache);
  const presentationService =
    options.presentationService ??
    new LivePresentationService(
      new InMemoryPresentationRepository(sessionStore),
      Date.now,
      (code, token) =>
        pairingService.verifyRemoteToken(code, token).then(Boolean),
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
    isCorsOriginAllowed,
    featureAccess,
    raffleService,
    { identityService, authorizationService },
    resolveTrustProxy(process.env.TRUST_PROXY),
  );
  registerAuthRoutes(app, identityService, limiter, isCorsOriginAllowed, {
    rbacRepository,
    authorizationService,
  });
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
      pairingService,
    ),
    moduleSettings,
    pairingService,
  );
  const documentConverter =
    options.documentConverter ?? new SandboxedDocumentConverter();
  const jobEngine = new BackgroundJobEngine(
    options.jobRepository ?? new InMemoryBackgroundJobRepository(),
    {
      onError: ({ operation, jobId, error }) => {
        const message = error instanceof Error ? error.message : String(error);
        app.log.warn(
          {
            component: "background-job-engine",
            operation,
            jobId,
            errorMessage: message.slice(0, 200),
          },
          "BackgroundJobEngine transient error",
        );
      },
    },
  );
  const conversionCache =
    options.conversionCacheRepository ??
    new InMemoryConversionCacheRepository();

  registerPresentationImportRoutes(
    app,
    presentationService,
    limiter,
    options.storage,
    documentConverter,
    moduleSettings,
    jobEngine,
    conversionCache,
  );
  registerJobRoutes(app, jobEngine, limiter);
  const detachJobRealtime = io
    ? attachJobRealtime(io, jobEngine, 400, identityService)
    : undefined;

  // Register scheduled StorageLifecycleManager cleanup job (dry-run by default unless explicitly enabled)
  const storageLifecycle = new StorageLifecycleManager(options.storage);
  const cleanupDryRun =
    process.env.MEETSTACK_STORAGE_CLEANUP_DRY_RUN !== "false";
  jobEngine.registerHandler("storage.cleanup", async (ctx) => {
    const activeStagingKeys =
      await jobEngine.repository.listActiveStagingKeys();
    const report = await storageLifecycle.runMaintenance(activeStagingKeys, {
      dryRun:
        typeof ctx.job.payload.dryRun === "boolean"
          ? ctx.job.payload.dryRun
          : cleanupDryRun,
      maxObjectsPerRun:
        typeof ctx.job.payload.maxObjectsPerRun === "number"
          ? ctx.job.payload.maxObjectsPerRun
          : 500,
    });
    const purgedCache = await conversionCache.purgeExpired(new Date());
    const purgedJobs = await jobEngine.repository.purgeExpired(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    );
    return {
      ...report,
      purgedConversionCache: purgedCache,
      purgedExpiredJobs: purgedJobs,
    };
  });

  let storageCleanupTimer: NodeJS.Timeout | null = null;
  if (!process.env.VITEST && options.storage) {
    const intervalMs = Math.max(
      60_000,
      Number(process.env.MEETSTACK_STORAGE_CLEANUP_INTERVAL_MS || 3_600_000),
    );
    storageCleanupTimer = setInterval(() => {
      void jobEngine
        .enqueue({
          type: "storage.cleanup",
          ownerId: "system",
          workspaceId: "default",
          idempotencyKey: `storage-cleanup:${Math.floor(Date.now() / intervalMs)}`,
          payload: { dryRun: cleanupDryRun },
          maxAttempts: 1,
        })
        .catch(() => {});
    }, intervalMs);
    storageCleanupTimer.unref();
  }

  void jobEngine.recoverStaleJobs("api_startup").catch(() => {});
  jobEngine.start();

  registerStorageRoutes(app, {
    storage: options.storage,
    repository:
      options.storageRepository ?? new InMemoryStorageFileRepository(),
    presentations: presentationService,
    limiter,
    raffle: raffleService,
  });
  app.addHook("onClose", async () => {
    if (storageCleanupTimer) clearInterval(storageCleanupTimer);
    detachJobRealtime?.();
    await jobEngine.stop();
    await documentConverter.shutdown?.();
    await cache.quit();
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
  // The racer authorizes its own host and calls the raffle as the server,
  // so it never stores the raffle host token.
  const mascotRacerService = new MascotRacerService(racerStoragePath, {
    create: (input) => raffleService.create(input),
    register: (code, input) => raffleService.register(code, input),
    ...raffleService.trustedHost(),
  });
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

  // Wave 7 — Event Core HTTP API & Session Binding
  const eventService =
    options.eventService ?? new EventService(new InMemoryEventRepository());
  const eventSessionResolver = createEventSessionResolver({
    presentationService,
    quizSession,
    wordCloudService,
    raffleService,
    mascotRacerService,
  });
  registerEventRoutes(
    app,
    eventService,
    limiter,
    eventSessionResolver,
    authorizationService,
    io,
  );

  // Security & Middleware
  app.register(helmet, {
    hsts: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
    frameguard: { action: "sameorigin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });

  app.addHook("onSend", async (request, reply) => {
    if (
      isHttpsRequest(request) &&
      !reply.getHeader("strict-transport-security")
    ) {
      reply.header(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }
  });

  app.register(cors, {
    origin: (origin, callback) => {
      callback(null, isCorsOriginAllowed(origin));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });

  const computeHealth = async () => {
    let databaseStatus = "in-memory";
    if (options.dbHealthCheck) {
      const isHealthy = await options.dbHealthCheck().catch(() => false);
      databaseStatus = isHealthy ? "healthy" : "unavailable";
    }

    const [redisStatus, storageStatus] = await Promise.all([
      options.redisHealthCheck
        ? options
            .redisHealthCheck()
            .then((healthy) => (healthy ? "healthy" : "unavailable"))
            .catch(() => "unavailable")
        : Promise.resolve("in-memory"),
      options.storage
        ? options.storage
            .ensureBucket()
            .then(() => "healthy")
            .catch(() => "unavailable")
        : Promise.resolve("off"),
    ]);
    const jobMetrics = jobEngine.getMetrics();
    const converterStats = documentConverter.getStats?.();
    const isReady = ![databaseStatus, redisStatus, storageStatus].includes(
      "unavailable",
    );
    return {
      isReady,
      payload: {
        status: isReady ? "ok" : "degraded",
        service: "meetstack-api",
        version: APP_VERSION,
        database: databaseStatus,
        redis: redisStatus,
        storage: storageStatus,
        backgroundJobs: {
          status: jobMetrics.running ? "running" : "stopped",
          active: jobMetrics.processing,
          pollErrors: jobMetrics.pollErrors,
          recoveryFailures: jobMetrics.recoveryFailures,
          heartbeatFailures: jobMetrics.heartbeatFailures,
        },
        documentProcessing: converterStats
          ? {
              activeProcesses: converterStats.activeProcesses,
              activePdf: converterStats.activePdfConversions,
              activePptx: converterStats.activePptxConversions,
            }
          : undefined,
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
    };
  };

  // Register core routes after rate-limit plugin is initialized so global rate limiting applies
  app.after(() => {
    // Liveness endpoint (always 200 while event loop is alive; avoids restart loops on dependency blips)
    app.get("/health/live", { config: { rateLimit: false } }, async () => ({
      status: "ok",
      service: "meetstack-api",
      version: APP_VERSION,
      uptime: process.uptime(),
      eventLoopLagP95Ms: Number(
        (eventLoopDelay.percentile(95) / 1e6).toFixed(2),
      ),
      timestamp: new Date().toISOString(),
    }));

    // Startup probe (explicit startup readiness semantics)
    app.get(
      "/health/startup",
      { config: { rateLimit: false } },
      async (_req, reply) => {
        const { isReady, payload } = await computeHealth();
        return reply.code(isReady ? 200 : 503).send(payload);
      },
    );

    // Lightweight Prometheus-compatible metrics endpoint (no external collector required)
    app.get(
      "/metrics",
      { config: { rateLimit: false } },
      async (_req, reply) => {
        const mem = process.memoryUsage();
        const cpu = process.cpuUsage();
        const sortedDurations = [...httpDurationsMs].sort((a, b) => a - b);
        const httpP95Ms =
          sortedDurations.length > 0
            ? sortedDurations[
                Math.min(
                  sortedDurations.length - 1,
                  Math.floor(sortedDurations.length * 0.95),
                )
              ]!
            : 0;
        const cacheStats = cache.getStats();
        const dbPoolStats = options.getDbPoolStats?.();
        const realtimeStats = io ? getRealtimeStats(io) : undefined;
        const jobMetrics = jobEngine.getMetrics();
        const storageStats = options.storage?.getStats?.();
        const converterStats = documentConverter.getStats?.();
        const lines = [
          "# HELP meetstack_http_requests_total Total HTTP requests handled",
          "# TYPE meetstack_http_requests_total counter",
          `meetstack_http_requests_total ${httpRequestsTotal}`,
          "# HELP meetstack_http_requests_in_flight Current HTTP requests in flight",
          "# TYPE meetstack_http_requests_in_flight gauge",
          `meetstack_http_requests_in_flight ${httpRequestsInFlight}`,
          "# HELP meetstack_http_errors_total Total HTTP 5xx responses",
          "# TYPE meetstack_http_errors_total counter",
          `meetstack_http_errors_total ${httpErrorsTotal}`,
          "# HELP meetstack_http_responses_by_class_total Total HTTP responses grouped by status class",
          "# TYPE meetstack_http_responses_by_class_total counter",
          `meetstack_http_responses_by_class_total{status_class="2xx"} ${httpStatusClasses["2xx"]}`,
          `meetstack_http_responses_by_class_total{status_class="3xx"} ${httpStatusClasses["3xx"]}`,
          `meetstack_http_responses_by_class_total{status_class="4xx"} ${httpStatusClasses["4xx"]}`,
          `meetstack_http_responses_by_class_total{status_class="5xx"} ${httpStatusClasses["5xx"]}`,
          "# HELP meetstack_http_request_duration_p95_ms Sliding-window HTTP request duration p95 in milliseconds",
          "# TYPE meetstack_http_request_duration_p95_ms gauge",
          `meetstack_http_request_duration_p95_ms ${httpP95Ms.toFixed(3)}`,
          "# HELP meetstack_event_loop_lag_p95_ms Event loop delay p95 in milliseconds",
          "# TYPE meetstack_event_loop_lag_p95_ms gauge",
          `meetstack_event_loop_lag_p95_ms ${(eventLoopDelay.percentile(95) / 1e6).toFixed(3)}`,
          "# HELP meetstack_process_uptime_seconds Process uptime in seconds",
          "# TYPE meetstack_process_uptime_seconds gauge",
          `meetstack_process_uptime_seconds ${process.uptime().toFixed(2)}`,
          "# HELP meetstack_process_cpu_user_seconds_total Total user CPU time spent in seconds",
          "# TYPE meetstack_process_cpu_user_seconds_total counter",
          `meetstack_process_cpu_user_seconds_total ${(cpu.user / 1e6).toFixed(3)}`,
          "# HELP meetstack_process_cpu_system_seconds_total Total system CPU time spent in seconds",
          "# TYPE meetstack_process_cpu_system_seconds_total counter",
          `meetstack_process_cpu_system_seconds_total ${(cpu.system / 1e6).toFixed(3)}`,
          "# HELP meetstack_process_resident_memory_bytes Process RSS in bytes",
          "# TYPE meetstack_process_resident_memory_bytes gauge",
          `meetstack_process_resident_memory_bytes ${mem.rss}`,
          "# HELP meetstack_process_heap_used_bytes Process V8 heap used in bytes",
          "# TYPE meetstack_process_heap_used_bytes gauge",
          `meetstack_process_heap_used_bytes ${mem.heapUsed}`,
          "# HELP meetstack_process_heap_total_bytes Process V8 heap total in bytes",
          "# TYPE meetstack_process_heap_total_bytes gauge",
          `meetstack_process_heap_total_bytes ${mem.heapTotal}`,
          ...(dbPoolStats
            ? [
                "# HELP meetstack_db_pool_total_connections Total PostgreSQL pool connections",
                "# TYPE meetstack_db_pool_total_connections gauge",
                `meetstack_db_pool_total_connections ${dbPoolStats.totalCount}`,
                "# HELP meetstack_db_pool_idle_connections Idle PostgreSQL pool connections",
                "# TYPE meetstack_db_pool_idle_connections gauge",
                `meetstack_db_pool_idle_connections ${dbPoolStats.idleCount}`,
                "# HELP meetstack_db_pool_waiting_clients Clients waiting for a PostgreSQL connection",
                "# TYPE meetstack_db_pool_waiting_clients gauge",
                `meetstack_db_pool_waiting_clients ${dbPoolStats.waitingCount}`,
                "# HELP meetstack_db_pool_errors_total Total PostgreSQL idle pool errors",
                "# TYPE meetstack_db_pool_errors_total counter",
                `meetstack_db_pool_errors_total ${dbPoolStats.poolErrors}`,
              ]
            : []),
          ...(cacheStats
            ? [
                "# HELP meetstack_cache_hits_total Total cache hits",
                "# TYPE meetstack_cache_hits_total counter",
                `meetstack_cache_hits_total ${cacheStats.hits}`,
                "# HELP meetstack_cache_local_hits_total Total local memory cache hits",
                "# TYPE meetstack_cache_local_hits_total counter",
                `meetstack_cache_local_hits_total ${cacheStats.localHits}`,
                "# HELP meetstack_cache_remote_hits_total Total remote Redis cache hits",
                "# TYPE meetstack_cache_remote_hits_total counter",
                `meetstack_cache_remote_hits_total ${cacheStats.remoteHits}`,
                "# HELP meetstack_cache_misses_total Total cache misses",
                "# TYPE meetstack_cache_misses_total counter",
                `meetstack_cache_misses_total ${cacheStats.misses}`,
                "# HELP meetstack_cache_errors_total Total remote Redis errors",
                "# TYPE meetstack_cache_errors_total counter",
                `meetstack_cache_errors_total ${cacheStats.errors}`,
                "# HELP meetstack_cache_evictions_total Total local cache evictions",
                "# TYPE meetstack_cache_evictions_total counter",
                `meetstack_cache_evictions_total ${cacheStats.evictions}`,
                "# HELP meetstack_cache_dirty_backlog Pending Redis invalidation backlog entries",
                "# TYPE meetstack_cache_dirty_backlog gauge",
                `meetstack_cache_dirty_backlog ${cacheStats.dirtyBacklog}`,
                "# HELP meetstack_cache_memory_entries Current local memory cache entry count",
                "# TYPE meetstack_cache_memory_entries gauge",
                `meetstack_cache_memory_entries ${cacheStats.memoryEntries}`,
                "# HELP meetstack_cache_memory_capacity Maximum local memory cache capacity",
                "# TYPE meetstack_cache_memory_capacity gauge",
                `meetstack_cache_memory_capacity ${cacheStats.maxMemoryEntries}`,
                "# HELP meetstack_cache_remote_latency_ms Average remote Redis operation latency in ms",
                "# TYPE meetstack_cache_remote_latency_ms gauge",
                `meetstack_cache_remote_latency_ms ${cacheStats.avgRemoteLatencyMs}`,
              ]
            : []),
          ...(realtimeStats
            ? [
                "# HELP meetstack_realtime_active_connections Active Socket.IO connections across all namespaces",
                "# TYPE meetstack_realtime_active_connections gauge",
                `meetstack_realtime_active_connections ${realtimeStats.activeConnections}`,
                "# HELP meetstack_realtime_connections_total Total Socket.IO connections accepted",
                "# TYPE meetstack_realtime_connections_total counter",
                `meetstack_realtime_connections_total ${realtimeStats.totalConnections}`,
                "# HELP meetstack_realtime_disconnections_total Total Socket.IO disconnections",
                "# TYPE meetstack_realtime_disconnections_total counter",
                `meetstack_realtime_disconnections_total ${realtimeStats.totalDisconnections}`,
                "# HELP meetstack_realtime_active_rooms Active Socket.IO rooms across all namespaces",
                "# TYPE meetstack_realtime_active_rooms gauge",
                `meetstack_realtime_active_rooms ${realtimeStats.activeRooms}`,
              ]
            : []),
          "# HELP meetstack_jobs_queued_total Total background jobs enqueued",
          "# TYPE meetstack_jobs_queued_total counter",
          `meetstack_jobs_queued_total ${jobMetrics.queued}`,
          "# HELP meetstack_jobs_processing Active background jobs currently processing",
          "# TYPE meetstack_jobs_processing gauge",
          `meetstack_jobs_processing ${jobMetrics.processing}`,
          "# HELP meetstack_jobs_completed_total Total background jobs completed",
          "# TYPE meetstack_jobs_completed_total counter",
          `meetstack_jobs_completed_total ${jobMetrics.completed}`,
          "# HELP meetstack_jobs_failed_total Total background jobs failed",
          "# TYPE meetstack_jobs_failed_total counter",
          `meetstack_jobs_failed_total ${jobMetrics.failed}`,
          "# HELP meetstack_jobs_cancelled_total Total background jobs cancelled",
          "# TYPE meetstack_jobs_cancelled_total counter",
          `meetstack_jobs_cancelled_total ${jobMetrics.cancelled}`,
          "# HELP meetstack_jobs_recovered_total Total background jobs recovered after interruption",
          "# TYPE meetstack_jobs_recovered_total counter",
          `meetstack_jobs_recovered_total ${jobMetrics.recovered}`,
          "# HELP meetstack_jobs_recovery_failures_total Total failed job recovery attempts",
          "# TYPE meetstack_jobs_recovery_failures_total counter",
          `meetstack_jobs_recovery_failures_total ${jobMetrics.recoveryFailures}`,
          "# HELP meetstack_jobs_poll_errors_total Total transient job polling errors",
          "# TYPE meetstack_jobs_poll_errors_total counter",
          `meetstack_jobs_poll_errors_total ${jobMetrics.pollErrors}`,
          "# HELP meetstack_jobs_lease_expirations_total Total jobs recovered due to lease expiration",
          "# TYPE meetstack_jobs_lease_expirations_total counter",
          `meetstack_jobs_lease_expirations_total ${jobMetrics.leaseExpirations}`,
          "# HELP meetstack_jobs_heartbeat_failures_total Total failed job lease heartbeat renewals",
          "# TYPE meetstack_jobs_heartbeat_failures_total counter",
          `meetstack_jobs_heartbeat_failures_total ${jobMetrics.heartbeatFailures}`,
          "# HELP meetstack_jobs_retries_total Total background job retries",
          "# TYPE meetstack_jobs_retries_total counter",
          `meetstack_jobs_retries_total ${jobMetrics.retries}`,
          "# HELP meetstack_jobs_avg_wait_ms Average background job queue wait time in ms",
          "# TYPE meetstack_jobs_avg_wait_ms gauge",
          `meetstack_jobs_avg_wait_ms ${jobMetrics.avgWaitMs}`,
          "# HELP meetstack_jobs_avg_processing_ms Average background job processing time in ms",
          "# TYPE meetstack_jobs_avg_processing_ms gauge",
          `meetstack_jobs_avg_processing_ms ${jobMetrics.avgProcessingMs}`,
          ...(storageStats
            ? [
                "# HELP meetstack_storage_bytes_uploaded_total Total bytes uploaded to object storage",
                "# TYPE meetstack_storage_bytes_uploaded_total counter",
                `meetstack_storage_bytes_uploaded_total ${storageStats.bytesUploaded}`,
                "# HELP meetstack_storage_bytes_downloaded_total Total bytes downloaded from object storage",
                "# TYPE meetstack_storage_bytes_downloaded_total counter",
                `meetstack_storage_bytes_downloaded_total ${storageStats.bytesDownloaded}`,
                "# HELP meetstack_storage_failures_total Total object storage operation failures",
                "# TYPE meetstack_storage_failures_total counter",
                `meetstack_storage_failures_total ${storageStats.failures}`,
                "# HELP meetstack_storage_aborted_transfers_total Total aborted storage transfers",
                "# TYPE meetstack_storage_aborted_transfers_total counter",
                `meetstack_storage_aborted_transfers_total ${storageStats.abortedTransfers}`,
              ]
            : []),
          ...(converterStats
            ? [
                "# HELP meetstack_converter_active_processes Active document conversion subprocesses",
                "# TYPE meetstack_converter_active_processes gauge",
                `meetstack_converter_active_processes ${converterStats.activeProcesses}`,
                "# HELP meetstack_converter_avg_duration_ms Average document conversion duration in ms",
                "# TYPE meetstack_converter_avg_duration_ms gauge",
                `meetstack_converter_avg_duration_ms ${converterStats.avgConversionMs}`,
              ]
            : []),
        ];
        return reply
          .type("text/plain; version=0.0.4; charset=utf-8")
          .send(`${lines.join("\n")}\n`);
      },
    );

    // Readiness endpoint (503 when any configured dependency is unavailable)
    app.get("/health/ready", async (_req, reply) => {
      const { isReady, payload } = await computeHealth();
      return reply.code(isReady ? 200 : 503).send(payload);
    });

    // Healthcheck Route (returns 503 on degraded so orchestrators/load balancers detect failures)
    app.get("/health", async (_req, reply) => {
      const { isReady, payload } = await computeHealth();
      return reply.code(isReady ? 200 : 503).send(payload);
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
  });

  return app;
}
