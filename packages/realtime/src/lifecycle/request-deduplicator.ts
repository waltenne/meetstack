export interface RequestDeduplicator {
  /**
   * Coalesces concurrent calls sharing the same scoped key into a single promise.
   * Entries are automatically removed when settled.
   */
  run: <T>(key: string, fn: () => Promise<T>) => Promise<T>;
  /**
   * Invalidates in-flight tracking for a key prefix (or all keys when omitted).
   * Callers holding an old promise will not share it with subsequent calls.
   */
  invalidate: (keyPrefix?: string) => void;
  /** Returns the number of currently tracked in-flight keys. */
  size: () => number;
  /** Clears all tracked in-flight keys. */
  clear: () => void;
}

/**
 * Browser-safe in-flight request deduplicator with prefix-scoped invalidation
 * for strict isolation across users, workspaces, and sessions.
 */
export function createRequestDeduplicator(): RequestDeduplicator {
  const inFlight = new Map<string, Promise<unknown>>();
  const epochs = new Map<string, number>();

  return {
    run<T>(key: string, fn: () => Promise<T>): Promise<T> {
      const existing = inFlight.get(key);
      if (existing) {
        return existing as Promise<T>;
      }

      const epoch = (epochs.get(key) ?? 0) + 1;
      epochs.set(key, epoch);

      let raw: Promise<T>;
      try {
        raw = Promise.resolve(fn());
      } catch (error) {
        raw = Promise.reject(error);
      }

      const promise = raw.finally(() => {
        if (epochs.get(key) === epoch) {
          inFlight.delete(key);
        }
      });

      inFlight.set(key, promise);
      return promise;
    },
    invalidate(keyPrefix?: string) {
      if (keyPrefix === undefined) {
        inFlight.clear();
        for (const [key, epoch] of epochs.entries()) {
          epochs.set(key, epoch + 1);
        }
        return;
      }
      for (const key of [...inFlight.keys()]) {
        if (key.startsWith(keyPrefix)) {
          inFlight.delete(key);
          epochs.set(key, (epochs.get(key) ?? 0) + 1);
        }
      }
    },
    size: () => inFlight.size,
    clear() {
      inFlight.clear();
      epochs.clear();
    },
  };
}
