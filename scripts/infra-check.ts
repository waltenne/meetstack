#!/usr/bin/env tsx
import http from "node:http";
import https from "node:https";
import pg from "pg";
import { Redis } from "ioredis";

const { Pool } = pg;

async function checkTcpOrHttp(
  urlStr: string,
  timeoutMs = 3000,
): Promise<{ ok: boolean; message: string }> {
  return new Promise((resolve) => {
    try {
      const u = new URL(urlStr);
      const isHttps = u.protocol === "https:";
      const client = isHttps ? https : http;

      const req = client.get(
        u,
        { timeout: timeoutMs, rejectUnauthorized: false },
        (res) => {
          if (res.statusCode && res.statusCode < 500) {
            resolve({ ok: true, message: `HTTP ${res.statusCode} (Healthy)` });
          } else {
            resolve({ ok: false, message: `HTTP ${res.statusCode}` });
          }
        },
      );
      req.on("error", (err) => resolve({ ok: false, message: err.message }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ ok: false, message: "Connection timeout" });
      });
    } catch (err: any) {
      resolve({ ok: false, message: err.message });
    }
  });
}

async function checkPostgres(
  connectionString: string,
): Promise<{ ok: boolean; message: string }> {
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 3000,
  });
  pool.on("error", () => undefined);
  try {
    const res = await pool.query("SELECT version()");
    await pool.end();
    const ver =
      res.rows[0]?.version?.split(" ")?.slice(0, 2)?.join(" ") || "PostgreSQL";
    return { ok: true, message: `${ver} connected successfully` };
  } catch (err: any) {
    await pool.end().catch(() => undefined);
    return { ok: false, message: err.message };
  }
}

async function checkRedis(
  url: string,
): Promise<{ ok: boolean; message: string }> {
  try {
    const redis = new Redis(url, {
      lazyConnect: true,
      connectTimeout: 2000,
      commandTimeout: 2000,
      maxRetriesPerRequest: 1,
    });
    redis.on("error", () => undefined);
    await redis.connect();
    const pong = await redis.ping();
    await redis.quit();
    return { ok: pong === "PONG", message: `Redis responded ${pong}` };
  } catch (err: any) {
    return { ok: false, message: err.message };
  }
}

async function main() {
  const databaseMode = process.env.DATABASE_MODE || "local";
  const redisMode = process.env.REDIS_MODE || "local";
  const storageMode = process.env.STORAGE_MODE || "local";

  const dbUrl =
    process.env.DATABASE_URL ||
    (databaseMode === "local"
      ? "postgres://meetstack:meetstack_secret@127.0.0.1:5434/meetstack"
      : "");
  const redisUrl =
    process.env.REDIS_URL ||
    (redisMode === "local" ? "redis://127.0.0.1:6379" : "");
  const s3Endpoint = process.env.S3_ENDPOINT || "http://127.0.0.1:9000";

  console.log(
    "==============================================================================",
  );
  console.log(
    "             MeetStack Event OS — Live Infrastructure Check                   ",
  );
  console.log(
    "==============================================================================\n",
  );

  let allPassed = true;

  // 1. Database Check
  console.log(`1. Database (${databaseMode.toUpperCase()} mode):`);
  if (!dbUrl) {
    console.log("   ⚠ DATABASE_URL not configured for external mode.\n");
  } else {
    const dbRes = await checkPostgres(dbUrl);
    if (dbRes.ok) {
      console.log(`   ✓ ${dbRes.message}\n`);
    } else {
      console.log(`   ✗ Database check failed: ${dbRes.message}`);
      console.log(
        "     (If local mode, ensure 'make docker-up' has been executed.)\n",
      );
      allPassed = false;
    }
  }

  // 2. Redis Check
  console.log(`2. Redis (${redisMode.toUpperCase()} mode):`);
  if (!redisUrl) {
    console.log("   ⚠ REDIS_URL not configured for external mode.\n");
  } else {
    const redisRes = await checkRedis(redisUrl);
    if (redisRes.ok) {
      console.log(`   ✓ ${redisRes.message}\n`);
    } else {
      console.log(`   ✗ Redis check failed: ${redisRes.message}`);
      console.log(
        "     (If local mode, ensure 'make docker-up' has been executed.)\n",
      );
      allPassed = false;
    }
  }

  // 3. Object Storage (RustFS / S3) Check
  console.log(`3. Object Storage (${storageMode.toUpperCase()} mode):`);
  const storageHealthUrl =
    storageMode === "local"
      ? `${s3Endpoint.replace(/\/$/, "")}/health/ready`
      : s3Endpoint;
  const storageRes = await checkTcpOrHttp(storageHealthUrl);
  if (storageRes.ok) {
    console.log(`   ✓ S3 Endpoint reachable: ${storageRes.message}\n`);
  } else {
    console.log(
      `   ✗ Storage check failed at ${storageHealthUrl}: ${storageRes.message}`,
    );
    console.log(
      "     (If local mode, ensure 'make docker-up' has been executed.)\n",
    );
    allPassed = false;
  }

  // 4. MeetStack API & Web
  console.log("4. Application Services:");
  const apiRes = await checkTcpOrHttp("http://127.0.0.1:3002/health");
  if (apiRes.ok) {
    console.log(`   ✓ API Backend is online: ${apiRes.message}`);
  } else {
    console.log(`   ○ API Backend offline on :3002 (${apiRes.message})`);
  }

  const webRes = await checkTcpOrHttp("http://127.0.0.1:3000/");
  if (webRes.ok) {
    console.log(`   ✓ Web Frontend is online: ${webRes.message}`);
  } else {
    console.log(`   ○ Web Frontend offline on :3000 (${webRes.message})`);
  }

  console.log(
    "\n==============================================================================",
  );
  if (allPassed) {
    console.log("✓ Infrastructure live verification completed successfully.");
  } else {
    console.log("⚠ One or more core infrastructure services are not ready.");
  }
}

main().catch((err) => {
  console.error("Infrastructure check encountered error:", err);
  process.exit(1);
});
