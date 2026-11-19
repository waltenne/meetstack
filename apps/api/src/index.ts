import { SessionService } from "@meetstack/core";
import {
  createDatabase,
  PostgresSessionRepository,
} from "@meetstack/core/server";
import { buildServer } from "./server.js";
import { validateEnv } from "./env.js";

async function start() {
  const env = validateEnv();

  let dbClose: (() => Promise<void>) | null = null;
  let dbHealthCheck: (() => Promise<boolean>) | undefined = undefined;
  let sessionService: SessionService | undefined = undefined;

  if (env.DATABASE_URL) {
    try {
      const { db, checkDbHealth, close } = createDatabase({
        connectionString: env.DATABASE_URL,
      });
      dbClose = close;
      dbHealthCheck = checkDbHealth;
      sessionService = new SessionService(new PostgresSessionRepository(db));
    } catch (dbErr) {
      console.warn(
        "[MeetStack API] Failed to initialize PostgreSQL pool, falling back to in-memory store:",
        dbErr,
      );
    }
  }

  const server = buildServer({
    sessionService,
    dbHealthCheck,
    corsOrigin: env.CORS_ORIGIN,
  });

  try {
    const address = await server.listen({ port: env.PORT, host: env.HOST });
    console.log(
      `[MeetStack API] Server running at ${address} in ${env.NODE_ENV} mode`,
    );
    console.log(`[MeetStack API] Health endpoint at ${address}/health`);
    console.log(`[MeetStack API] Tools endpoint at ${address}/api/tools`);
    if (env.DATABASE_URL && dbClose) {
      console.log(`[MeetStack API] PostgreSQL: connected`);
    } else {
      console.log(`[MeetStack API] PostgreSQL: using in-memory fallback`);
    }
    if (env.REDIS_URL) {
      console.log(`[MeetStack API] Redis: configured (${env.REDIS_URL})`);
    } else {
      console.log(`[MeetStack API] Redis: using in-memory fallback`);
    }
  } catch (err) {
    console.error("[MeetStack API] Startup error:", err);
    if (dbClose) await dbClose().catch(() => undefined);
    process.exit(1);
  }

  const signals = ["SIGINT", "SIGTERM"];
  for (const signal of signals) {
    process.on(signal, async () => {
      console.log(`[MeetStack API] Received ${signal}, closing gracefully...`);
      await server.close();
      if (dbClose) {
        await dbClose().catch(() => undefined);
      }
      process.exit(0);
    });
  }
}

start();
