import { Redis } from "ioredis";
import type { ConnectionOptions } from "node:tls";
import { isIP } from "node:net";

export class RedisUnavailableError extends Error {
  constructor() {
    super("Redis unavailable; distributed operation refused");
  }
}

export function validateRedisConnectionUrl(
  value: string,
  requireTls = false,
): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid Redis connection configuration");
  }
  if (
    !["redis:", "rediss:"].includes(url.protocol) ||
    !value.startsWith(url.protocol) ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid Redis connection configuration");
  if (requireTls && url.protocol !== "rediss:")
    throw new Error("External Redis requires TLS");
}

const segment = (value: string) =>
  encodeURIComponent(value).replace(/\*/g, "%2A");
export const cacheKeys = {
  session: (id: string) => `meetstack:session:${segment(id)}`,
  rate: (ip: string) => `meetstack:rate:${segment(ip)}`,
  presence: (sessionId: string, participantId: string) =>
    `meetstack:presence:${segment(sessionId)}:${segment(participantId)}`,
};
const rateScript = `local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}`;
const consumeOnceScript = `local value = redis.call('GET', KEYS[1])
if value then redis.call('DEL', KEYS[1]) end
return value`;

export interface CacheOptions {
  url?: string;
  client?: Redis;
  maxMemoryEntries?: number;
  maxPayloadBytes?: number;
  maxDirtyEntries?: number;
  now?: () => number;
  strictMode?: boolean;
  tls?: ConnectionOptions;
  connectTimeout?: number;
  commandTimeout?: number;
}

const OVERFLOW_SAFE_PATTERNS = [
  "meetstack:session:*",
  "meetstack:presence:*",
] as const;

export class RedisCache {
  private readonly client?: Redis;
  private readonly memory = new Map<
    string,
    { value: string; expiresAt: number }
  >();
  private readonly dirtyExactKeys = new Set<string>();
  private readonly dirtyPatterns = new Set<string>();
  private readonly maxDirtyEntries: number;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly now: () => number;
  private readonly maxMemoryEntries: number;
  private readonly maxPayloadBytes: number;
  private recovery?: Promise<boolean>;
  private hits = 0;
  private localHits = 0;
  private remoteHits = 0;
  private misses = 0;
  private errors = 0;
  private evictions = 0;
  private remoteOps = 0;
  private remoteLatencyTotalMs = 0;
  readonly strictMode: boolean;

  constructor(options: CacheOptions = {}) {
    this.strictMode = options.strictMode ?? false;
    if (this.strictMode && !options.url && !options.client)
      throw new Error("Strict Redis requires a connection");
    if (options.tls?.rejectUnauthorized === false)
      throw new Error("Redis requires verified TLS");
    if (options.url) validateRedisConnectionUrl(options.url);
    const hostname = options.url
      ? new URL(options.url).hostname.replace(/^\[|\]$/g, "")
      : undefined;
    this.now = options.now ?? Date.now;
    this.maxMemoryEntries = options.maxMemoryEntries ?? 10000;
    this.maxPayloadBytes = options.maxPayloadBytes ?? 1_048_576;
    this.maxDirtyEntries = options.maxDirtyEntries ?? 5000;
    if (!Number.isInteger(this.maxMemoryEntries) || this.maxMemoryEntries < 1)
      throw new Error("Invalid memory cache limit");
    if (!Number.isInteger(this.maxPayloadBytes) || this.maxPayloadBytes < 1)
      throw new Error("Invalid max payload size");
    if (!Number.isInteger(this.maxDirtyEntries) || this.maxDirtyEntries < 1)
      throw new Error("Invalid max dirty entries limit");
    this.client =
      options.client ??
      (options.url
        ? new Redis(options.url, {
            lazyConnect: true,
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
            connectTimeout: options.connectTimeout ?? 1000,
            commandTimeout: options.commandTimeout ?? 1000,
            ...(options.url.startsWith("rediss:") || options.tls
              ? {
                  tls: {
                    ...(hostname && !isIP(hostname)
                      ? { servername: hostname }
                      : {}),
                    ...options.tls,
                    rejectUnauthorized: true,
                  },
                }
              : {}),
            retryStrategy: (attempt) => Math.min(attempt * 100, 3000),
          })
        : undefined);
    this.client?.on("error", () => undefined);
    if (this.client?.status === "wait")
      void this.client.connect().catch(() => undefined);
  }

  private validateKey(key: string) {
    if (!key.startsWith("meetstack:") || /[*?[\]\\]/.test(key))
      throw new Error("Invalid MeetStack cache key");
  }

  private ttl(seconds: number) {
    if (!Number.isInteger(seconds) || seconds <= 0)
      throw new Error("TTL must be a positive integer");
  }

  private localGet(key: string): string | null {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.memory.delete(key);
      this.evictions++;
      return null;
    }
    return entry.value;
  }

  private localSet(key: string, value: string, ttlSeconds: number) {
    const now = this.now();
    // Bounded O(1) incremental cleanup of up to 8 expired entries at the head
    let checked = 0;
    for (const [storedKey, entry] of this.memory) {
      if (checked >= 8) break;
      checked++;
      if (entry.expiresAt <= now) {
        this.memory.delete(storedKey);
        this.evictions++;
      }
    }
    if (!this.memory.has(key) && this.memory.size >= this.maxMemoryEntries) {
      let evicted = false;
      for (const [storedKey, entry] of this.memory) {
        if (entry.expiresAt <= now) {
          this.memory.delete(storedKey);
          this.evictions++;
          evicted = true;
          if (this.memory.size < this.maxMemoryEntries) break;
        }
      }
      if (!evicted && this.memory.size >= this.maxMemoryEntries) {
        this.memory.delete(this.memory.keys().next().value!);
        this.evictions++;
      }
    }
    // Refresh insertion order for FIFO/LRU approximation
    this.memory.delete(key);
    this.memory.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
  }

  private async keys(pattern: string): Promise<string[]> {
    const found = new Set<string>();
    let cursor = "0";
    do {
      const result = await this.client!.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100,
      );
      cursor = result[0];
      for (const key of result[1]) found.add(key);
    } while (cursor !== "0");
    return [...found];
  }

  private collapseDirtyToSafeNamespaces() {
    this.dirtyExactKeys.clear();
    this.dirtyPatterns.clear();
    for (const safePattern of OVERFLOW_SAFE_PATTERNS) {
      this.dirtyPatterns.add(safePattern);
    }
  }

  private hasSafeOverflowCollapsed() {
    return OVERFLOW_SAFE_PATTERNS.every((p) => this.dirtyPatterns.has(p));
  }

  private markDirtyKey(key: string) {
    // Never enqueue rate-limit keys for bulk wipe on overflow; exact keys only if room
    if (this.hasSafeOverflowCollapsed()) return;
    if (this.dirtyExactKeys.size >= this.maxDirtyEntries) {
      this.collapseDirtyToSafeNamespaces();
      return;
    }
    this.dirtyExactKeys.add(key);
  }

  private markDirtyPattern(pattern: string) {
    if (this.hasSafeOverflowCollapsed()) return;
    if (!pattern.includes("*")) {
      this.markDirtyKey(pattern);
      return;
    }
    if (this.dirtyPatterns.size >= 1000) {
      this.collapseDirtyToSafeNamespaces();
      return;
    }
    this.dirtyPatterns.add(pattern);
  }

  private async ready(): Promise<boolean> {
    if (this.client?.status !== "ready") return false;
    if (this.recovery) return this.recovery;
    this.recovery = (async () => {
      try {
        if (this.dirtyExactKeys.size > 0) {
          const exactBatch = [...this.dirtyExactKeys];
          for (let offset = 0; offset < exactBatch.length; offset += 100) {
            const chunk = exactBatch.slice(offset, offset + 100);
            await this.client!.del(...chunk);
            for (const k of chunk) this.dirtyExactKeys.delete(k);
          }
        }
        for (const pattern of [...this.dirtyPatterns]) {
          const keys = await this.keys(pattern);
          for (let offset = 0; offset < keys.length; offset += 100)
            await this.client!.del(...keys.slice(offset, offset + 100));
          this.dirtyPatterns.delete(pattern);
        }
        return true;
      } catch {
        return false;
      }
    })();
    try {
      return await this.recovery;
    } finally {
      this.recovery = undefined;
    }
  }

  private async remote<T>(operation: () => Promise<T>): Promise<T | undefined> {
    if (!(await this.ready())) {
      if (this.strictMode) throw new RedisUnavailableError();
      return undefined;
    }
    const startedAt = performance.now();
    try {
      const result = await operation();
      this.remoteOps++;
      this.remoteLatencyTotalMs += performance.now() - startedAt;
      return result;
    } catch {
      this.errors++;
      if (this.strictMode) throw new RedisUnavailableError();
      return undefined;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    this.validateKey(key);
    const value = await this.remote(() => this.client!.get(key));
    if (value !== undefined) {
      if (value === null) {
        this.misses++;
        return null;
      }
      this.hits++;
      this.remoteHits++;
      return JSON.parse(value) as T;
    }
    const local = this.localGet(key);
    if (local === null) {
      this.misses++;
      return null;
    }
    this.hits++;
    this.localHits++;
    return JSON.parse(local) as T;
  }

  /**
   * Stampede-safe single-flight cache read-through helper.
   * Concurrent callers for the same key share a single in-flight factory promise.
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    ttlSeconds = 60,
  ): Promise<T> {
    this.validateKey(key);
    this.ttl(ttlSeconds);
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const promise = (async () => {
      const cached = await this.get<T>(key);
      if (cached !== null) return cached;
      const value = await factory();
      if (value !== undefined && value !== null) {
        await this.set(key, value, ttlSeconds);
      }
      return value;
    })().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  getStats() {
    return {
      hits: this.hits,
      localHits: this.localHits,
      remoteHits: this.remoteHits,
      misses: this.misses,
      errors: this.errors,
      evictions: this.evictions,
      dirtyBacklog: this.dirtyExactKeys.size + this.dirtyPatterns.size,
      memoryEntries: this.memory.size,
      maxMemoryEntries: this.maxMemoryEntries,
      avgRemoteLatencyMs:
        this.remoteOps > 0
          ? Number((this.remoteLatencyTotalMs / this.remoteOps).toFixed(3))
          : 0,
      remoteStatus: this.client?.status ?? "in-memory",
    };
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    this.validateKey(key);
    this.ttl(ttlSeconds);
    const encoded = JSON.stringify(value);
    if (encoded === undefined)
      throw new Error("Cache value must be JSON serializable");
    if (Buffer.byteLength(encoded, "utf8") > this.maxPayloadBytes)
      throw new Error("Cache payload exceeds maxPayloadBytes");
    if (!this.strictMode) this.localSet(key, encoded, ttlSeconds);
    if (
      (await this.remote(() =>
        this.client!.set(key, encoded, "EX", ttlSeconds),
      )) !== undefined
    )
      return;
    if (this.client) this.markDirtyKey(key);
  }

  async del(key: string): Promise<void> {
    this.validateKey(key);
    this.memory.delete(key);
    if ((await this.remote(() => this.client!.del(key))) !== undefined) return;
    if (this.client) this.markDirtyKey(key);
  }

  /**
   * Atomically retrieves and deletes a key (single-use consumption).
   * Safe against concurrent replays across multiple API instances when Redis is active.
   * Fail-closed when a Redis client is configured and unreachable so distributed
   * deployments never silently degrade to process-local memory.
   */
  async consumeOnce<T>(key: string): Promise<T | null> {
    this.validateKey(key);
    if (this.client) {
      const remoteValue = await this.remote(
        () =>
          this.client!.eval(consumeOnceScript, 1, key) as Promise<
            string | null
          >,
      );
      if (remoteValue === undefined) {
        throw new RedisUnavailableError();
      }
      this.memory.delete(key);
      if (remoteValue === null) return null;
      return JSON.parse(remoteValue) as T;
    }
    const local = this.localGet(key);
    this.memory.delete(key);
    if (local === null) return null;
    return JSON.parse(local) as T;
  }

  async invalidatePattern(pattern: string): Promise<void> {
    const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
    this.validateKey(prefix);
    for (const key of this.memory.keys())
      if (pattern.endsWith("*") ? key.startsWith(prefix) : key === prefix)
        this.memory.delete(key);
    const deleted = await this.remote(async () => {
      const keys = await this.keys(pattern);
      for (let offset = 0; offset < keys.length; offset += 100)
        await this.client!.del(...keys.slice(offset, offset + 100));
      return true;
    });
    if (deleted) return;
    if (this.client) this.markDirtyPattern(pattern);
  }

  async heartbeat(
    sessionId: string,
    participantId: string,
    ttlSeconds = 30,
  ): Promise<void> {
    await this.set(
      cacheKeys.presence(sessionId, participantId),
      true,
      ttlSeconds,
    );
  }

  async activeCount(sessionId: string): Promise<number> {
    const prefix = `meetstack:presence:${segment(sessionId)}:`;
    const remoteCount = await this.remote(async () => {
      const keys = await this.keys(`${prefix}*`);
      let count = 0;
      for (let offset = 0; offset < keys.length; offset += 100)
        count += await this.client!.exists(...keys.slice(offset, offset + 100));
      return count;
    });
    if (remoteCount !== undefined) return remoteCount;
    let count = 0;
    for (const key of this.memory.keys())
      if (key.startsWith(prefix) && this.localGet(key) !== null) count++;
    return count;
  }

  async rateLimit(ip: string, limit: number, windowSeconds: number) {
    this.ttl(windowSeconds);
    if (!Number.isInteger(limit) || limit < 1)
      throw new Error("Rate limit must be positive");
    const key = cacheKeys.rate(ip);
    const remoteRate = await this.remote(
      () =>
        this.client!.eval(rateScript, 1, key, windowSeconds) as Promise<
          [number, number]
        >,
    );
    if (remoteRate) {
      const [count, ttl] = remoteRate;
      if (!this.strictMode) this.localSet(key, String(count), Math.max(1, ttl));
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: Math.max(0, ttl),
      };
    }
    const previous = this.localGet(key);
    const count = Number(previous ?? 0) + 1;
    const expiresAt =
      this.memory.get(key)?.expiresAt ?? this.now() + windowSeconds * 1000;
    const ttl = Math.max(1, Math.ceil((expiresAt - this.now()) / 1000));
    this.localSet(key, String(count), ttl);
    this.memory.get(key)!.expiresAt = expiresAt;
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: ttl,
    };
  }

  async checkHealth(timeoutMs = 3000): Promise<boolean> {
    if (!this.client) return false;
    const deadline = Date.now() + timeoutMs;
    while (this.client.status !== "ready" && Date.now() < deadline) {
      if (this.client.status === "end") return false;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    if (this.client.status !== "ready") return false;
    try {
      return (await this.client.ping()) === "PONG";
    } catch {
      return false;
    }
  }

  async quit(timeoutMs = 2000): Promise<void> {
    if (this.client && this.client.status === "ready") {
      try {
        await Promise.race([
          this.client.quit(),
          new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
        ]);
      } catch {
        /* fall back to disconnect */
      }
    }
    this.close();
  }

  close(): void {
    this.client?.disconnect();
    this.memory.clear();
    this.dirtyExactKeys.clear();
    this.dirtyPatterns.clear();
  }
}
