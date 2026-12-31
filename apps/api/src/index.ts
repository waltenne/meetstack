import { InMemorySessionStore, type SessionStore } from "@meetstack/core";
import {
  createDatabase,
  databaseOptionsFromEnv,
  S3StorageAdapter,
  PublicUrlResolver,
  PostgresStorageFileRepository,
  InMemoryStorageFileRepository,
  PostgresSessionRepository,
  PostgresRaffleRepository,
  RedisCache,
  PostgresPresentationRepository,
  InMemoryPresentationRepository,
  PostgresIdentityRepository,
  InMemoryIdentityRepository,
  PostgresRbacRepository,
  InMemoryRbacRepository,
  PostgresBackgroundJobRepository,
  InMemoryBackgroundJobRepository,
  PostgresConversionCacheRepository,
  InMemoryConversionCacheRepository,
  AuthorizationService,
  RbacService,
  IdentityService,
  EventService,
  PostgresEventRepository,
  InMemoryEventRepository,
  createSmtpMailerFromEnv,
  type RafflePersistence,
} from "@meetstack/core/server";
import {
  InMemoryLiveRaffleRepository,
  LiveRaffleService,
} from "@meetstack/module-live-raffle/server";
import { buildServer } from "./server.js";
import { LivePresentationService } from "@meetstack/module-live-presentations/server";
import { validateEnv } from "./env.js";

async function start() {
  const env = validateEnv();

  console.log("[MeetStack API] Boot configuration:", {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    host: env.HOST,
    databaseMode: env.DATABASE_MODE,
    databaseConfigured: Boolean(env.DATABASE_URL),
    redisMode: env.REDIS_MODE,
    redisConfigured: Boolean(env.REDIS_URL),
    storageMode: env.STORAGE_MODE,
    storageCredentialsConfigured: Boolean(
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY,
    ),
  });

  const databaseOptions = databaseOptionsFromEnv(env);
  const database = databaseOptions
    ? createDatabase(databaseOptions)
    : undefined;
  const cache = new RedisCache({
    url: env.REDIS_URL,
    strictMode: env.REDIS_MODE === "external" || env.REDIS_STRICT_MODE === true,
    connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
    commandTimeout: env.REDIS_COMMAND_TIMEOUT_MS,
    ...(env.REDIS_TLS_CA
      ? { tls: { ca: env.REDIS_TLS_CA.replaceAll("\\n", "\n") } }
      : {}),
  });
  const storage =
    env.STORAGE_MODE === "off"
      ? undefined
      : new S3StorageAdapter({
          bucket: env.S3_BUCKET!,
          region: env.S3_REGION,
          endpoint: env.S3_ENDPOINT,
          forcePathStyle:
            env.S3_FORCE_PATH_STYLE ?? env.STORAGE_MODE === "local",
          publicUrl: env.S3_PUBLIC_URL,
          publicEndpoint: env.S3_PUBLIC_ENDPOINT,
          credentials:
            env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
              ? {
                  accessKeyId: env.S3_ACCESS_KEY_ID,
                  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
                  sessionToken: env.S3_SESSION_TOKEN,
                }
              : undefined,
        });
  const sessionStore: SessionStore = database
    ? new PostgresSessionRepository(database.db)
    : new InMemorySessionStore();
  const raffleRepository: RafflePersistence = database
    ? new PostgresRaffleRepository(database.db)
    : new InMemoryLiveRaffleRepository(sessionStore);

  const publicUrlResolver = new PublicUrlResolver({
    mode: env.TUNNEL_MODE,
    publicUrl: env.PUBLIC_URL,
    tunnelUrl: env.TUNNEL_URL,
    lanUrl: env.LAN_URL,
  });

  // Auto-discover Cloudflare Quick Tunnel hostname when running in quick/auto mode
  const refreshQuickTunnel = async () => {
    if (
      (env.TUNNEL_MODE !== "quick" && env.TUNNEL_MODE !== "auto") ||
      env.TUNNEL_URL
    ) {
      return;
    }
    const metricsBase = (
      process.env.TUNNEL_METRICS_URL || "http://tunnel:2000"
    ).replace(/\/+$/, "");
    for (const url of [
      `${metricsBase}/quicktunnel`,
      "http://127.0.0.1:2000/quicktunnel",
    ]) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
        if (!res.ok) continue;
        const data = (await res.json()) as { hostname?: string };
        if (
          typeof data?.hostname === "string" &&
          /^[a-z0-9-]+\.trycloudflare\.com$/i.test(data.hostname.trim())
        ) {
          publicUrlResolver.setDiscoveredTunnelUrl(
            `https://${data.hostname.trim()}`,
          );
          return;
        }
      } catch {
        /* ignore while cloudflared initializes */
      }
    }
  };
  void refreshQuickTunnel();
  const tunnelInterval = setInterval(() => void refreshQuickTunnel(), 15_000);
  tunnelInterval.unref?.();

  // Fail-closed in production: never silently fall back to in-memory IAM/RBAC persistence
  const mailer = createSmtpMailerFromEnv(env);
  const identityRepo = database
    ? new PostgresIdentityRepository(database.db)
    : env.NODE_ENV === "production"
      ? null
      : new InMemoryIdentityRepository();
  const rbacRepo = database
    ? new PostgresRbacRepository(database.db)
    : env.NODE_ENV === "production"
      ? null
      : new InMemoryRbacRepository(identityRepo ?? undefined);
  const identityService = identityRepo
    ? new IdentityService(identityRepo, {
        bootstrapToken: env.MEETSTACK_BOOTSTRAP_TOKEN,
        publicBaseUrl: env.PUBLIC_URL || env.LAN_URL || env.TUNNEL_URL,
        mailer,
      })
    : null;
  const authorizationService = rbacRepo
    ? new AuthorizationService(rbacRepo)
    : null;
  const rbacService =
    rbacRepo && identityRepo && authorizationService
      ? new RbacService(rbacRepo, identityRepo, authorizationService)
      : null;

  // Durable background jobs & conversion cache:
  // PostgreSQL installations always use persistent repositories.
  // InMemory fallback is explicit and restricted to non-production dev/test without PostgreSQL.
  if (!database && env.NODE_ENV === "production") {
    throw new Error(
      "Durable background job persistence requires PostgreSQL in production (silent InMemory fallback is forbidden).",
    );
  }
  const jobRepository = database
    ? new PostgresBackgroundJobRepository(database.db)
    : new InMemoryBackgroundJobRepository();
  const conversionCacheRepository = database
    ? new PostgresConversionCacheRepository(database.db)
    : new InMemoryConversionCacheRepository();
  const eventService = new EventService(
    database
      ? new PostgresEventRepository(database.db)
      : new InMemoryEventRepository(),
  );

  const server = buildServer({
    publicUrlResolver,
    sessionStore,
    identityService,
    rbacRepository: rbacRepo,
    authorizationService,
    rbacService,
    eventService,
    raffleService: new LiveRaffleService(raffleRepository, cache),
    presentationService: new LivePresentationService(
      database
        ? new PostgresPresentationRepository(database.db)
        : new InMemoryPresentationRepository(sessionStore),
    ),
    cache,
    storage,
    storageRepository: database
      ? new PostgresStorageFileRepository(database.db)
      : new InMemoryStorageFileRepository(),
    jobRepository,
    conversionCacheRepository,
    redisHealthCheck: env.REDIS_URL ? () => cache.checkHealth() : undefined,
    dbHealthCheck: database?.checkDbHealth,
    getDbPoolStats: database?.getPoolStats,
    corsOrigin: env.CORS_ORIGIN,
  });

  server.addHook("onClose", async () => {
    clearInterval(tunnelInterval);
    await cache.quit();
    await database?.close();
  });

  try {
    if (database && !(await database.checkDbHealth())) {
      throw new Error("Database unavailable");
    }
    if (
      cache.strictMode &&
      !(await cache.checkHealth(env.REDIS_CONNECT_TIMEOUT_MS))
    ) {
      throw new Error("Redis unavailable");
    }
    await storage?.ensureBucket({
      createIfMissing: env.STORAGE_MODE === "local",
    });
    const address = await server.listen({ port: env.PORT, host: env.HOST });
    console.log(
      `[MeetStack API] Server running at ${address} in ${env.NODE_ENV} mode`,
    );
    console.log(`[MeetStack API] Health endpoint at ${address}/health`);
    console.log(`[MeetStack API] Tools endpoint at ${address}/api/tools`);
    if (database) {
      console.log(
        `[MeetStack API] PostgreSQL: connected (durable background jobs & conversion cache enabled)`,
      );
    } else {
      console.log(
        `[MeetStack API] PostgreSQL: using explicit non-durable in-memory fallback (dev/test only)`,
      );
    }
    if (env.REDIS_URL) {
      console.log("[MeetStack API] Redis: configured");
    } else {
      console.log(`[MeetStack API] Redis: using in-memory fallback`);
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    console.error(
      `[MeetStack API] Startup failed (${error.name}): verify configuration and database readiness.`,
    );
    await server.close();
    process.exitCode = 1;
    return;
  }

  let isShuttingDown = false;
  const signals = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.once(signal, async () => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`[MeetStack API] Received ${signal}, closing gracefully...`);
      const forceTimer = setTimeout(() => {
        console.error(
          "[MeetStack API] Graceful shutdown timed out, forcing exit.",
        );
        process.exit(1);
      }, 10_000);
      forceTimer.unref();
      try {
        await server.close();
        clearTimeout(forceTimer);
        process.exitCode = 0;
      } catch {
        clearTimeout(forceTimer);
        process.exitCode = 1;
      }
    });
  }
}

void start().catch(() => {
  console.error("[MeetStack API] Initialization failed.");
  process.exitCode = 1;
});
