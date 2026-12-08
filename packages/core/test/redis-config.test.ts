import { describe, expect, it } from "vitest";
import { RedisCache, validateRedisConnectionUrl } from "../src/cache/redis.js";

describe("Redis connection URL validation", () => {
  it("accepts supported schemes, auth and database indexes", () => {
    for (const url of [
      "redis://localhost:6379",
      "redis://:password@localhost:6379/0",
      "redis://localhost:6379/3",
      "rediss://example.com:6380",
      "rediss://:password@example.com:6380/1",
    ])
      expect(() => validateRedisConnectionUrl(url)).not.toThrow();
  });

  it("rejects schemes, queries and fragments outside the contract", () => {
    for (const url of [
      "localhost:6379",
      "http://localhost:6379",
      "redis://localhost:6379?db=1",
      "redis://localhost:6379#fragment",
      "REDIS://localhost:6379",
      "not a url",
    ])
      expect(() => validateRedisConnectionUrl(url)).toThrow(
        "Invalid Redis connection configuration",
      );
  });

  it("requires the TLS scheme when external access is requested", () => {
    expect(() =>
      validateRedisConnectionUrl("redis://example.com:6379", true),
    ).toThrow("External Redis requires TLS");
    expect(() =>
      validateRedisConnectionUrl("rediss://example.com:6379", true),
    ).not.toThrow();
  });
});

describe("RedisCache constructor guards", () => {
  it("refuses strict mode without any connection source", () => {
    expect(() => new RedisCache({ strictMode: true })).toThrow(
      "Strict Redis requires a connection",
    );
    const cache = new RedisCache({
      strictMode: true,
      url: "redis://localhost:6379",
    });
    expect(cache.strictMode).toBe(true);
    cache.close();
  });

  it("refuses unverified TLS", () => {
    expect(
      () =>
        new RedisCache({
          url: "rediss://example.com:6379",
          tls: { rejectUnauthorized: false },
        }),
    ).toThrow("Redis requires verified TLS");
  });

  it("refuses invalid memory cache limits", () => {
    for (const maxMemoryEntries of [0, -1, 3.5])
      expect(() => new RedisCache({ maxMemoryEntries })).toThrow(
        "Invalid memory cache limit",
      );
  });

  it("reports unhealthy without a client", async () => {
    const cache = new RedisCache();
    await expect(cache.checkHealth()).resolves.toBe(false);
    cache.close();
  });

  it("stops health checks before connecting a lazy client", async () => {
    const cache = new RedisCache({ url: "redis://127.0.0.1:1" });
    await expect(cache.checkHealth(50)).resolves.toBe(false);
    cache.close();
  });
});
