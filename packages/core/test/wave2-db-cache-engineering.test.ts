import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  RedisCache,
  RedisUnavailableError,
  cacheKeys,
} from "../src/cache/redis.js";
import { createDatabase } from "../src/db/client.js";
import { getPgErrorInfo, isPgUniqueViolation } from "../src/db/pg-errors.js";
import { SessionCodeConflictError } from "../src/errors.js";
import { PostgresIdentityRepository } from "../src/iam/repository.js";
import { RaffleConflictError } from "../src/raffle-persistence.js";
import { PostgresRaffleRepository } from "../src/repositories/postgres-raffle-repository.js";
import { PostgresSessionRepository } from "../src/repositories/postgres-session-repository.js";

describe("Wave 2: pg-errors helper", () => {
  it("extracts code and constraint from direct and Drizzle-wrapped errors", () => {
    const direct = { code: "23505", constraint: "sessions_code_unique" };
    const wrapped = {
      cause: { code: "23505", constraint: "roles_slug_unique" },
    };

    expect(getPgErrorInfo(direct)).toEqual({
      code: "23505",
      constraint: "sessions_code_unique",
    });
    expect(isPgUniqueViolation(direct, "sessions_code_unique")).toBe(true);
    expect(isPgUniqueViolation(direct, "other_constraint")).toBe(false);
    expect(isPgUniqueViolation(wrapped, ["roles_slug_unique", "other"])).toBe(
      true,
    );
    expect(isPgUniqueViolation(new Error("generic"))).toBe(false);
  });
});

describe("Wave 2: RedisCache 2.0", () => {
  it("deduplicates concurrent cache misses with getOrSet (stampede protection)", async () => {
    const cache = new RedisCache();
    let factoryCalls = 0;

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        cache.getOrSet(
          cacheKeys.session("stampede-1"),
          async () => {
            factoryCalls++;
            await new Promise((r) => setTimeout(r, 20));
            return { ok: true, id: "stampede-1" };
          },
          60,
        ),
      ),
    );

    expect(factoryCalls).toBe(1);
    for (const r of results) {
      expect(r).toEqual({ ok: true, id: "stampede-1" });
    }
    const stats = cache.getStats();
    expect(stats.memoryEntries).toBe(1);
    cache.close();
  });

  it("enforces maxPayloadBytes and tracks evictions and capacity", async () => {
    let nowMs = 1_000_000;
    const cache = new RedisCache({
      maxMemoryEntries: 3,
      maxPayloadBytes: 64,
      now: () => nowMs,
    });

    await expect(
      cache.set(cacheKeys.session("too-big"), { data: "x".repeat(100) }, 60),
    ).rejects.toThrow("Cache payload exceeds maxPayloadBytes");

    await cache.set(cacheKeys.session("k1"), { n: 1 }, 10);
    await cache.set(cacheKeys.session("k2"), { n: 2 }, 10);
    await cache.set(cacheKeys.session("k3"), { n: 3 }, 60);

    // Advance time so k1 and k2 expire; incremental cleanup on next set evicts them
    nowMs += 15_000;
    await cache.set(cacheKeys.session("k4"), { n: 4 }, 60);

    const stats = cache.getStats();
    expect(stats.evictions).toBeGreaterThanOrEqual(2);
    expect(stats.memoryEntries).toBe(2);
    expect(stats.maxMemoryEntries).toBe(3);
    cache.close();
  });
});

const DATABASE_URL =
  process.env.MEETSTACK_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
const REDIS_URL = process.env.MEETSTACK_TEST_REDIS_URL ?? process.env.REDIS_URL;

describe.skipIf(!DATABASE_URL)("Wave 2: PostgreSQL real integration", () => {
  it("verifies Wave 2 indexes, concurrent uniqueness, and atomic bulk revoke", async () => {
    const database = createDatabase({ connectionString: DATABASE_URL! });
    try {
      // 1. Verify all 3 Wave 2 indexes exist in pg_indexes
      const idxResult = await database.pool.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN (
          'sessions_expires_at_idx',
          'presentations_deck_id_idx',
          'user_roles_user_workspace_idx'
        )`,
      );
      const names = idxResult.rows.map((r) => r.indexname).sort();
      expect(names).toEqual([
        "presentations_deck_id_idx",
        "sessions_expires_at_idx",
        "user_roles_user_workspace_idx",
      ]);

      // 2. Concurrent session creation with identical code -> exactly 1 succeeds, others throw SessionCodeConflictError
      const sessionRepo = new PostgresSessionRepository(database.db);
      const code = `W2${randomUUID().slice(0, 4).toUpperCase()}`;
      const makeSession = () => ({
        id: randomUUID(),
        publicCode: code,
        toolId: "live-raffle",
        status: "active" as const,
        version: 1,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      const outcomes = await Promise.allSettled([
        sessionRepo.save(makeSession()),
        sessionRepo.save(makeSession()),
        sessionRepo.save(makeSession()),
      ]);
      const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
      const rejected = outcomes.filter(
        (o): o is PromiseRejectedResult => o.status === "rejected",
      );
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(2);
      for (const r of rejected) {
        expect(r.reason).toBeInstanceOf(SessionCodeConflictError);
      }

      // 3. Concurrent duplicate participant in PostgresRaffleRepository.addParticipant -> RaffleConflictError
      const raffleRepo = new PostgresRaffleRepository(database.db);
      const raffleSession = makeSession();
      raffleSession.publicCode = `R2${randomUUID().slice(0, 4).toUpperCase()}`;
      await raffleRepo.createSession(raffleSession, {
        title: "Wave 2 Concurrency Raffle",
        maxWinnersPerDraw: 1,
        allowRepeatWinners: false,
        hostTokenHash: "a".repeat(64),
      });
      const pOutcomes = await Promise.allSettled([
        raffleRepo.addParticipant(raffleSession.id, { name: "Alice Wave2" }),
        raffleRepo.addParticipant(raffleSession.id, { name: "Alice Wave2" }),
      ]);
      expect(pOutcomes.filter((o) => o.status === "fulfilled").length).toBe(1);
      const pRejected = pOutcomes.filter(
        (o): o is PromiseRejectedResult => o.status === "rejected",
      );
      expect(pRejected.length).toBe(1);
      expect(pRejected[0]!.reason).toBeInstanceOf(RaffleConflictError);

      // 4. Atomic revokeAllSessionsForUser (single UPDATE, preserves exceptSessionId)
      const iamRepo = new PostgresIdentityRepository(database.db);
      const uniqueSuffix = randomUUID().slice(0, 8);
      const user = await iamRepo.createUser({
        name: "Wave2 User",
        username: `w2_${uniqueSuffix}`,
        usernameNormalized: `w2_${uniqueSuffix}`,
        email: `w2_${uniqueSuffix}@example.com`,
        emailNormalized: `w2_${uniqueSuffix}@example.com`,
        passwordHash: "hash",
        role: "viewer",
      });
      const s1 = await iamRepo.createSession({
        userId: user.id,
        tokenHash:
          randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        csrfSecret: "csrf1",
        ipAddress: null,
        userAgent: null,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      await iamRepo.createSession({
        userId: user.id,
        tokenHash:
          randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        csrfSecret: "csrf2",
        ipAddress: null,
        userAgent: null,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      await iamRepo.createSession({
        userId: user.id,
        tokenHash:
          randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        csrfSecret: "csrf3",
        ipAddress: null,
        userAgent: null,
        expiresAt: new Date(Date.now() + 3600_000),
      });

      const revokedCount = await iamRepo.revokeAllSessionsForUser(
        user.id,
        "wave2_test",
        new Date(),
        s1.id,
      );
      expect(revokedCount).toBe(2);

      // 5. Pool stats telemetry
      const poolStats = database.getPoolStats();
      expect(poolStats.totalCount).toBeGreaterThanOrEqual(1);
      expect(poolStats.poolErrors).toBe(0);
    } finally {
      await database.close();
    }
  });
});

describe.skipIf(!REDIS_URL)(
  "Wave 2: Redis real integration & resilience",
  () => {
    it("tracks remote hits, latency, and degrades gracefully when unavailable", async () => {
      const cache = new RedisCache({ url: REDIS_URL! });
      try {
        expect(await cache.checkHealth(3000)).toBe(true);
        const key = cacheKeys.session(`redis-w2-${randomUUID()}`);
        await cache.set(key, { status: "live" }, 30);
        const val = await cache.get<{ status: string }>(key);
        expect(val).toEqual({ status: "live" });
        const stats = cache.getStats();
        expect(stats.remoteHits).toBeGreaterThanOrEqual(1);
        expect(stats.avgRemoteLatencyMs).toBeGreaterThan(0);
        await cache.del(key);
      } finally {
        await cache.quit();
      }

      // Strict mode against closed/unreachable port throws RedisUnavailableError
      const strictBroken = new RedisCache({
        url: "redis://127.0.0.1:1",
        strictMode: true,
        connectTimeout: 200,
        commandTimeout: 200,
      });
      try {
        await expect(strictBroken.get(cacheKeys.session("x"))).rejects.toThrow(
          RedisUnavailableError,
        );
      } finally {
        strictBroken.close();
      }
    });
  },
);
