import { describe, expect, it } from "vitest";
import { CriticalRateLimiter } from "../src/critical-rate-limiter.js";

describe("CriticalRateLimiter", () => {
  it("keeps a sliding window during Redis failure and reconnection", async () => {
    let now = 0;
    let online = false;
    const cache = {
      rateLimit: async () => {
        if (!online) throw new Error("offline");
        return { allowed: true, remaining: 100, retryAfterSeconds: 60 };
      },
    };
    const limiter = new CriticalRateLimiter(cache, () => now);
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    now = 30000;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    online = true;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(false);
    now = 60000;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(false);
  });

  it("does not evict live quotas when memory capacity is exhausted", async () => {
    let now = 0;
    const limiter = new CriticalRateLimiter(
      {
        rateLimit: async () => ({
          allowed: true,
          remaining: 0,
          retryAfterSeconds: 60,
        }),
      },
      () => now,
      1,
    );
    expect((await limiter.consume("first", 1, 60)).allowed).toBe(true);
    expect((await limiter.consume("other", 1, 60)).allowed).toBe(false);
    expect((await limiter.consume("first", 1, 60)).allowed).toBe(false);
    now = 60001;
    expect((await limiter.consume("other", 1, 60)).allowed).toBe(true);
  });

  it("retains quotas whose windows are longer than one minute", async () => {
    let now = 0;
    const limiter = new CriticalRateLimiter(
      {
        rateLimit: async () => ({
          allowed: true,
          remaining: 0,
          retryAfterSeconds: 120,
        }),
      },
      () => now,
      1,
    );
    await limiter.consume("long", 1, 120);
    now = 60001;
    expect((await limiter.consume("other", 1, 60)).allowed).toBe(false);
    expect((await limiter.consume("long", 1, 120)).allowed).toBe(false);
  });
});
