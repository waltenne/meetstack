/**
 * Shared Socket.IO lifecycle, resilience, event deduplication, and
 * non-destructive idempotency helpers for Wave 6.
 *
 * Pure TypeScript / browser-safe (no Node-only imports).
 */

export interface ResilientSocketOptionsInput {
  path?: string;
  auth?: Record<string, unknown>;
  reconnectionAttempts?: number;
  reconnectionDelay?: number;
  reconnectionDelayMax?: number;
  randomizationFactor?: number;
  withCredentials?: boolean;
}

export interface ResilientSocketOptions {
  path: string;
  transports: ["websocket", "polling"];
  reconnection: true;
  reconnectionAttempts: number;
  reconnectionDelay: number;
  reconnectionDelayMax: number;
  randomizationFactor: number;
  withCredentials: boolean;
  auth?: Record<string, unknown>;
}

/**
 * Standardized Socket.IO options with bounded exponential backoff and jitter
 * to avoid thundering-herd reconnect storms when a LAN server recovers.
 */
export function buildResilientSocketOptions(
  input: ResilientSocketOptionsInput = {},
): ResilientSocketOptions {
  const options: ResilientSocketOptions = {
    path: input.path ?? "/socket.io",
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: input.reconnectionAttempts ?? Infinity,
    reconnectionDelay: input.reconnectionDelay ?? 500,
    reconnectionDelayMax: input.reconnectionDelayMax ?? 10000,
    randomizationFactor: input.randomizationFactor ?? 0.3,
    withCredentials: input.withCredentials ?? true,
  };
  if (input.auth) {
    options.auth = input.auth;
  }
  return options;
}

export interface EventDeduplicator {
  /** Returns true if the event key has not been seen yet (accept), false if duplicate. */
  accept: (eventKey: string) => boolean;
  /** Clears recorded event keys (call on session change / reset). */
  reset: () => void;
  /** Current number of tracked keys. */
  size: () => number;
}

/**
 * Bounded LRU-like event deduplicator to drop duplicate realtime deliveries
 * without unbounded memory growth.
 */
export function createEventDeduplicator(maxEntries = 256): EventDeduplicator {
  const limit =
    Number.isFinite(maxEntries) && maxEntries > 0
      ? Math.floor(maxEntries)
      : 256;
  const seen = new Set<string>();
  const order: string[] = [];

  return {
    accept(eventKey: string): boolean {
      if (!eventKey) return true;
      if (seen.has(eventKey)) return false;
      seen.add(eventKey);
      order.push(eventKey);
      while (order.length > limit) {
        const oldest = order.shift();
        if (oldest !== undefined) seen.delete(oldest);
      }
      return true;
    },
    reset(): void {
      seen.clear();
      order.length = 0;
    },
    size(): number {
      return seen.size;
    },
  };
}

export interface ActionGuardOptions {
  /** Whether this action is destructive (destructive actions are NEVER auto-replayed). */
  destructive?: boolean;
}

export interface IdempotentActionGuard {
  /**
   * Executes `fn` once per active `actionKey`. Concurrent duplicate calls with
   * the same key share the in-flight promise or are skipped when already done.
   * Destructive actions are always marked `autoReplayAllowed: false`.
   */
  run: <T>(
    actionKey: string,
    fn: () => Promise<T>,
    options?: ActionGuardOptions,
  ) => Promise<{
    status: "executed" | "duplicate_skipped";
    autoReplayAllowed: boolean;
    value?: T;
  }>;
  /** Clears completed state for a key (preserves active in-flight work). */
  clear: (actionKey: string) => void;
  /** Clears all tracked keys and advances generation so stale completions are ignored. */
  reset: () => void;
  /** Whether an action key is currently in flight. */
  isInFlight: (actionKey: string) => boolean;
  /** Explicit invariant: destructive operations are never eligible for auto-replay. */
  canAutoReplay: (options?: ActionGuardOptions) => boolean;
}

export function createIdempotentActionGuard(): IdempotentActionGuard {
  const inFlight = new Set<string>();
  const completed = new Set<string>();
  let generation = 0;

  return {
    async run<T>(
      actionKey: string,
      fn: () => Promise<T>,
      options?: ActionGuardOptions,
    ) {
      const autoReplayAllowed = !options?.destructive;
      if (inFlight.has(actionKey) || completed.has(actionKey)) {
        return { status: "duplicate_skipped" as const, autoReplayAllowed };
      }
      const runGeneration = generation;
      inFlight.add(actionKey);
      try {
        const value = await fn();
        if (runGeneration === generation) {
          completed.add(actionKey);
        }
        return { status: "executed" as const, autoReplayAllowed, value };
      } finally {
        // Only remove in-flight entry if this run still belongs to the active generation.
        if (runGeneration === generation) {
          inFlight.delete(actionKey);
        }
      }
    },
    clear(actionKey: string): void {
      completed.delete(actionKey);
    },
    reset(): void {
      generation += 1;
      inFlight.clear();
      completed.clear();
    },
    isInFlight(actionKey: string): boolean {
      return inFlight.has(actionKey);
    },
    canAutoReplay(options?: ActionGuardOptions): boolean {
      return !options?.destructive;
    },
  };
}
