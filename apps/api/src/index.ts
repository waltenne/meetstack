import { InMemorySessionStore, type SessionStore } from "@meetstack/core";
import {
  createDatabase,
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

  const database = env.DATABASE_URL
    ? createDatabase({ connectionString: env.DATABASE_URL })
    : undefined;
  const cache = new RedisCache({ url: env.REDIS_URL });
  const sessionStore: SessionStore = database
    ? new PostgresSessionRepository(database.db)
    : new InMemorySessionStore();
  const raffleRepository: RafflePersistence = database
    ? new PostgresRaffleRepository(database.db)
    : new InMemoryLiveRaffleRepository(sessionStore);

  const server = buildServer({
    sessionStore,
    raffleService: new LiveRaffleService(raffleRepository, cache),
    presentationService: new LivePresentationService(
      database
        ? new PostgresPresentationRepository(database.db)
        : new InMemoryPresentationRepository(sessionStore),
    ),
    cache,
    dbHealthCheck: database?.checkDbHealth,
    corsOrigin: env.CORS_ORIGIN,
  });

  server.addHook("onClose", async () => {
    await database?.close();
  });
  try {
    if (database && !(await database.checkDbHealth()))
      throw new Error("Database unavailable");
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
  } catch {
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
