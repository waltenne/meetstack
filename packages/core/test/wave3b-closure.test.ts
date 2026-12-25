import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Redis } from "ioredis";
import { RedisCache, cacheKeys } from "../src/cache/redis.js";
import { createDatabase } from "../src/db/client.js";
import { IamError } from "../src/iam/errors.js";
import { PostgresRbacRepository } from "../src/iam/rbac-repository.js";

describe("Wave 3B: Redis overflow namespace isolation", () => {
  it("collapses overflow only to safe cache namespaces and preserves meetstack:rate:*", async () => {
    const deletedKeys: string[] = [];
    const scannedPatterns: string[] = [];
    let status: "reconnecting" | "ready" = "reconnecting";

    const fakeClient = {
      get status() {
        return status;
      },
      on: () => fakeClient,
      connect: async () => undefined,
      disconnect: () => undefined,
      set: async () => "OK",
      del: async (...keys: string[]) => {
        deletedKeys.push(...keys);
        return keys.length;
      },
      scan: async (_cursor: string, _match: string, pattern: string) => {
        scannedPatterns.push(pattern);
        if (pattern === "meetstack:session:*") {
          return ["0", ["meetstack:session:s1"]];
        }
        return ["0", []];
      },
    } as unknown as Redis;

    const cache = new RedisCache({
      client: fakeClient,
      maxDirtyEntries: 5,
    });

    // While Redis is down, write 10 session keys -> triggers overflow collapse
    for (let i = 0; i < 10; i++) {
      await cache.set(cacheKeys.session(`k${i}`), { i }, 60);
    }

    // Backlog collapsed to exactly 2 safe namespace patterns (session + presence), NOT meetstack:*
    expect(cache.getStats().dirtyBacklog).toBe(2);

    // Reconnect and trigger reconciliation
    status = "ready";
    await cache.set(cacheKeys.session("after-reconnect"), { ok: true }, 60);

    expect(scannedPatterns).toContain("meetstack:session:*");
    expect(scannedPatterns).toContain("meetstack:presence:*");
    expect(scannedPatterns).not.toContain("meetstack:*");
    expect(scannedPatterns).not.toContain("meetstack:rate:*");
    expect(deletedKeys).toContain("meetstack:session:s1");
    expect(cache.getStats().dirtyBacklog).toBe(0);
    cache.close();
  });

  it("preserves pending invalidations on partial reconciliation failure and retries on next reconnect", async () => {
    let status: "reconnecting" | "ready" = "reconnecting";
    let failFirstDel = true;
    const deletedKeys: string[] = [];

    const fakeClient = {
      get status() {
        return status;
      },
      on: () => fakeClient,
      connect: async () => undefined,
      disconnect: () => undefined,
      set: async () => "OK",
      del: async (...keys: string[]) => {
        if (failFirstDel) {
          failFirstDel = false;
          throw new Error("Transient Redis network blip");
        }
        deletedKeys.push(...keys);
        return keys.length;
      },
      scan: async () => ["0", []],
    } as unknown as Redis;

    const cache = new RedisCache({ client: fakeClient, maxDirtyEntries: 50 });

    // Prolonged outage: enqueue exact keys while Redis is down
    await cache.set(cacheKeys.session("p1"), { a: 1 }, 60);
    await cache.set(cacheKeys.session("p2"), { a: 2 }, 60);
    expect(cache.getStats().dirtyBacklog).toBe(2);

    // First reconnect attempt fails partially during DEL -> pending keys MUST remain in backlog
    status = "ready";
    await cache.set(cacheKeys.session("p3"), { a: 3 }, 60);
    expect(cache.getStats().dirtyBacklog).toBeGreaterThanOrEqual(2);

    // Second reconnect attempt succeeds -> all pending keys are flushed
    await cache.set(cacheKeys.session("p4"), { a: 4 }, 60);
    expect(deletedKeys).toContain("meetstack:session:p1");
    expect(deletedKeys).toContain("meetstack:session:p2");
    expect(cache.getStats().dirtyBacklog).toBe(0);
    cache.close();
  });
});

const DATABASE_URL =
  process.env.MEETSTACK_TEST_DATABASE_URL ?? process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)(
  "Wave 3B: PostgreSQL real concurrent RBAC optimistic locking",
  () => {
    it("allows exactly 1 of 2 concurrent updates with same expectedVersion and returns 409 for the other", async () => {
      const database = createDatabase({ connectionString: DATABASE_URL! });
      try {
        const repo = new PostgresRbacRepository(database.db);
        const slug = `w3b-role-${randomUUID().slice(0, 8)}`;
        const created = await repo.createCustomRole({
          slug,
          displayName: "Wave 3B Initial",
          description: "concurrency test",
          scopeType: "global",
          permissions: ["presentations.operate"],
          grantedBy: null,
        });
        expect(created.version).toBe(1);

        // Two simultaneous updates with expectedVersion: 1
        const outcomes = await Promise.allSettled([
          repo.updateCustomRole(created.id, {
            displayName: "Wave 3B Update A",
            expectedVersion: 1,
          }),
          repo.updateCustomRole(created.id, {
            displayName: "Wave 3B Update B",
            expectedVersion: 1,
          }),
        ]);

        const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
        const rejected = outcomes.filter(
          (o): o is PromiseRejectedResult => o.status === "rejected",
        );

        expect(fulfilled.length).toBe(1);
        expect(rejected.length).toBe(1);
        expect(rejected[0]!.reason).toBeInstanceOf(IamError);
        expect((rejected[0]!.reason as IamError).code).toBe(
          "ROLE_VERSION_CONFLICT",
        );
        expect((rejected[0]!.reason as IamError).statusCode).toBe(409);

        // Verify permissions were preserved and version incremented to 2
        const finalRole = await repo.findRoleByIdOrSlug(created.id);
        expect(finalRole?.version).toBe(2);
        expect(finalRole?.permissions).toEqual(["presentations.operate"]);

        // System role protection
        const admin = await repo.findRoleByIdOrSlug("admin");
        expect(admin).not.toBeNull();
        const sysUpdate = await repo.updateCustomRole(admin!.id, {
          displayName: "Should Not Update",
        });
        expect(sysUpdate).toBeNull();
      } finally {
        await database.close();
      }
    });
  },
);
