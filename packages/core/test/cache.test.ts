import { afterEach, describe, expect, it } from "vitest";
import { Redis } from "ioredis";
import {
  RedisCache,
  cacheKeys,
  RedisUnavailableError,
} from "../src/cache/redis.js";

describe("RedisCache memory fallback", () => {
  const caches: RedisCache[] = [];
  let now = 0;
  function create(options: ConstructorParameters<typeof RedisCache>[0] = {}) {
    const cache = new RedisCache({ now: () => now, ...options });
    caches.push(cache);
    return cache;
  }
  afterEach(() => {
    caches.splice(0).forEach((cache) => cache.close());
    now = 0;
  });

  it("round-trips JSON, expires, deletes and invalidates only matching keys", async () => {
    const cache = create();
    await cache.set(cacheKeys.session("one"), { active: true }, 2);
    await cache.set(cacheKeys.session("two"), [1, 2], 10);
    await cache.heartbeat("room", "person");
    expect(await cache.get(cacheKeys.session("one"))).toEqual({ active: true });
    now = 2000;
    expect(await cache.get(cacheKeys.session("one"))).toBeNull();
    await cache.invalidatePattern("meetstack:session:*");
    expect(await cache.get(cacheKeys.session("two"))).toBeNull();
    expect(await cache.activeCount("room")).toBe(1);
    await cache.del(cacheKeys.presence("room", "person"));
    expect(await cache.activeCount("room")).toBe(0);
  });

  it("refreshes heartbeat TTL and isolates session presence", async () => {
    const cache = create();
    await cache.heartbeat("room", "alice", 2);
    await cache.heartbeat("room", "bob", 2);
    await cache.heartbeat("other", "charlie", 2);
    now = 1000;
    await cache.heartbeat("room", "alice", 2);
    now = 2000;
    expect(await cache.activeCount("room")).toBe(1);
    now = 3000;
    expect(await cache.activeCount("room")).toBe(0);
  });

  it("enforces a fixed rate window without extending it on each request", async () => {
    const cache = create();
    expect((await cache.rateLimit("127.0.0.1", 2, 10)).allowed).toBe(true);
    now = 500;
    expect((await cache.rateLimit("127.0.0.1", 2, 10)).remaining).toBe(0);
    expect((await cache.rateLimit("127.0.0.1", 2, 10)).allowed).toBe(false);
    now = 10000;
    expect((await cache.rateLimit("127.0.0.1", 2, 10)).allowed).toBe(true);
  });

  it("rejects invalid keys, TTLs and glob injection", async () => {
    const cache = create();
    await expect(cache.set("other:key", true)).rejects.toThrow();
    await expect(
      cache.set(cacheKeys.session("one"), true, 0),
    ).rejects.toThrow();
    await expect(cache.invalidatePattern("meetstack:*:*")).rejects.toThrow();
    expect(cacheKeys.presence("*", "[a]")).not.toContain("*");
    await expect(cache.rateLimit("ip", 0, 1)).rejects.toThrow();
  });

  it("bounds the local cache and works when Redis cannot connect", async () => {
    const cache = create({ maxMemoryEntries: 1, url: "redis://127.0.0.1:1" });
    await cache.set(cacheKeys.session("one"), 1);
    await cache.set(cacheKeys.session("two"), 2);
    expect(await cache.get(cacheKeys.session("one"))).toBeNull();
    expect(await cache.get(cacheKeys.session("two"))).toBe(2);
  });

  it("fails closed for every distributed operation in strict mode", async () => {
    const cache = create({ strictMode: true, url: "redis://127.0.0.1:1" });
    for (const operation of [
      () => cache.get(cacheKeys.session("one")),
      () => cache.set(cacheKeys.session("one"), true),
      () => cache.del(cacheKeys.session("one")),
      () => cache.invalidatePattern("meetstack:session:*"),
      () => cache.heartbeat("session", "participant"),
      () => cache.activeCount("session"),
      () => cache.rateLimit("ip", 1, 60),
    ])
      await expect(operation()).rejects.toBeInstanceOf(RedisUnavailableError);
    expect(await cache.checkHealth(1)).toBe(false);
  });

  it("rejects unsafe TLS options and non-Redis URLs", () => {
    expect(() => create({ strictMode: true })).toThrow();
    expect(() => create({ url: "https://example.com" })).toThrow();
    expect(() => create({ url: "rediss://example.com?tls=false" })).toThrow();
    expect(() =>
      create({
        url: "rediss://example.com",
        tls: { rejectUnauthorized: false },
      }),
    ).toThrow();
  });
});

describe.skipIf(!process.env.MEETSTACK_TEST_REDIS_URL)(
  "Redis server integration",
  () => {
    it("shares strict quotas between instances and refuses disconnected fallback", async () => {
      const clients = [
        new Redis(process.env.MEETSTACK_TEST_REDIS_URL!, { lazyConnect: true }),
        new Redis(process.env.MEETSTACK_TEST_REDIS_URL!, { lazyConnect: true }),
      ];
      await Promise.all(clients.map((client) => client.connect()));
      const caches = clients.map(
        (client) => new RedisCache({ client, strictMode: true }),
      );
      const key = `strict-${Date.now()}`;
      try {
        expect(await caches[0]!.checkHealth()).toBe(true);
        const results = await Promise.all(
          Array.from({ length: 20 }, (_, index) =>
            caches[index % 2]!.rateLimit(key, 5, 30),
          ),
        );
        expect(results.filter((result) => result.allowed)).toHaveLength(5);
        clients[0]!.disconnect();
        await expect(caches[0]!.rateLimit(key, 5, 30)).rejects.toBeInstanceOf(
          RedisUnavailableError,
        );
      } finally {
        await clients[1]!.del(cacheKeys.rate(key));
        caches.forEach((cache) => cache.close());
      }
    });
    it("shares cache/presence and atomically limits concurrent requests", async () => {
      const client = new Redis(process.env.MEETSTACK_TEST_REDIS_URL!, {
        lazyConnect: true,
      });
      await client.connect();
      const cache = new RedisCache({ client });
      const prefix = `integration-${Date.now()}`;
      try {
        await cache.set(cacheKeys.session(prefix), { stored: true }, 30);
        expect(await client.get(cacheKeys.session(prefix))).toBe(
          '{"stored":true}',
        );
        expect(await cache.get(cacheKeys.session(prefix))).toEqual({
          stored: true,
        });
        await cache.heartbeat(prefix, "alice", 30);
        await cache.heartbeat(prefix, "bob", 30);
        expect(await cache.activeCount(prefix)).toBe(2);
        await client.pexpire(cacheKeys.presence(prefix, "alice"), 1);
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(await cache.activeCount(prefix)).toBe(1);
        const results = await Promise.all(
          Array.from({ length: 20 }, () => cache.rateLimit(prefix, 5, 30)),
        );
        expect(results.filter((result) => result.allowed)).toHaveLength(5);
        expect(await client.ttl(cacheKeys.rate(prefix))).toBeGreaterThan(0);
        await cache.invalidatePattern(`meetstack:presence:${prefix}:*`);
        expect(await cache.activeCount(prefix)).toBe(0);
        await cache.del(cacheKeys.session(prefix));
        expect(await cache.get(cacheKeys.session(prefix))).toBeNull();
        await cache.set(cacheKeys.session(prefix), "old", 30);
        client.disconnect();
        await cache.set(cacheKeys.session(prefix), "local", 30);
        expect(await cache.get(cacheKeys.session(prefix))).toBe("local");
        await client.connect();
        expect(await cache.get(cacheKeys.session(prefix))).toBeNull();
        expect(await client.get(cacheKeys.session(prefix))).toBeNull();
        await cache.set(cacheKeys.session(prefix), "fresh", 30);
        expect(await cache.get(cacheKeys.session(prefix))).toBe("fresh");
      } finally {
        await client.del(cacheKeys.rate(prefix), cacheKeys.session(prefix));
        cache.close();
      }
    });
  },
);
