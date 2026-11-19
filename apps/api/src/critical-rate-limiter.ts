import type { RedisCache } from "@meetstack/core/server";
import { RedisUnavailableError } from "@meetstack/core/server";

export class CriticalRateLimiter {
  private readonly requests = new Map<
    string,
    { timestamps: number[]; expiresAt: number }
  >();
  constructor(
    private readonly cache: Pick<RedisCache, "rateLimit"> &
      Partial<Pick<RedisCache, "strictMode">>,
    private readonly now: () => number = Date.now,
    private readonly capacity = 10000,
  ) {}

  async consume(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const now = this.now();
    const cutoff = now - windowSeconds * 1000;
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      !Number.isInteger(windowSeconds) ||
      windowSeconds < 1
    )
      throw new Error("Invalid rate limit");
    const entries = (this.requests.get(key)?.timestamps ?? []).filter(
      (timestamp) => timestamp > cutoff,
    );
    if (entries.length >= limit)
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((entries[0]! - cutoff) / 1000),
        ),
      };
    if (!this.requests.has(key) && this.requests.size >= this.capacity) {
      for (const [storedKey, entry] of this.requests)
        if (entry.expiresAt <= now) this.requests.delete(storedKey);
      if (this.requests.size >= this.capacity)
        return { allowed: false, retryAfterSeconds: 60 };
    }
    entries.push(now);
    this.requests.set(key, {
      timestamps: entries,
      expiresAt: now + windowSeconds * 1000,
    });
    try {
      const remote = await this.cache.rateLimit(key, limit, windowSeconds);
      return {
        allowed: remote.allowed,
        retryAfterSeconds: remote.retryAfterSeconds,
      };
    } catch (error) {
      if (this.cache.strictMode || error instanceof RedisUnavailableError)
        throw new RedisUnavailableError();
      return { allowed: true, retryAfterSeconds: windowSeconds };
    }
  }
}
