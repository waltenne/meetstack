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

  console.error("[DEBUG1] env.PORT:", env.PORT);
  console.error("[DEBUG1] env.HOST:", env.HOST);
  console.error("[DEBUG1] env.DATABASE_URL:", env.DATABASE_URL);
  console.error("[DEBUG1] env.REDIS_URL:", env.REDIS_URL);
  console.error("[DEBUG1] env.STORAGE_MODE:", env.STORAGE_MODE);
  console.error("[DEBUG1] env.S3_ACCESS_KEY_ID:", env.S3_ACCESS_KEY_ID);
  console.error("[DEBUG1] env.S3_SECRET_ACCESS_KEY:", env.S3_SECRET_ACCESS_KEY);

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

  const server = buildServer({
    publicUrlResolver,
    sessionStore,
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
    redisHealthCheck: env.REDIS_URL ? () => cache.checkHealth() : undefined,
    dbHealthCheck: database?.checkDbHealth,
    corsOrigin: env.CORS_ORIGIN,
  });

  server.addHook("onClose", async () => {
    await database?.close();
  });

  console.error("[DEBUG] About to enter startup sequence");
  try {
    console.error("[DEBUG] Starting startup checks step 1/4: database health");
    if (database && !(await database.checkDbHealth())) {
      console.error("[DEBUG] Database health FAILED");
      throw new Error("Database unavailable");
    }
    console.error("[DEBUG] Database health check PASSED");
    console.error("[DEBUG] Starting startup checks step 2/4: redis health");
    if (
      cache.strictMode &&
      !(await cache.checkHealth(env.REDIS_CONNECT_TIMEOUT_MS))
    ) {
      console.error("[DEBUG] Redis health FAILED");
      throw new Error("Redis unavailable");
    }
    console.error("[DEBUG] Redis health check PASSED");
    console.error("[DEBUG] Starting startup checks step 3/4: storage bucket");
    await storage?.ensureBucket({
      createIfMissing: env.STORAGE_MODE === "local",
    });
    console.error("[DEBUG] Storage bucket check PASSED");
    console.error("[DEBUG] Starting startup checks step 4/4: server listen");
    const address = await server.listen({ port: env.PORT, host: env.HOST });
    console.log(
      `[MeetStack API] Server running at ${address} in ${env.NODE_ENV} mode`,
    );
    console.log(`[MeetStack API] Health endpoint at ${address}/health`);
    console.log(`[MeetStack API] Tools endpoint at ${address}/api/tools`);
    if (database) {
      console.log(`[MeetStack API] PostgreSQL: connected`);
    } else {
      console.log(`[MeetStack API] PostgreSQL: using in-memory fallback`);
    }
    if (env.REDIS_URL) {
      console.log("[MeetStack API] Redis: configured");
    } else {
      console.log(`[MeetStack API] Redis: using in-memory fallback`);
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    console.error("[DEBUG] Startup FAILED with error:", error);
    console.error("[DEBUG] Startup FAILED stack trace:", error.stack);
    console.error(
      "[MeetStack API] Startup failed; verify configuration and database readiness.",
    );
    await server.close();
    process.exitCode = 1;
    return;
  }

  const signals = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.once(signal, async () => {
      console.log(`[MeetStack API] Received ${signal}, closing gracefully...`);
      await server.close();
      process.exitCode = 0;
    });
  }
}

void start().catch(() => {
  console.error("[MeetStack API] Initialization failed.");
  process.exitCode = 1;
});
