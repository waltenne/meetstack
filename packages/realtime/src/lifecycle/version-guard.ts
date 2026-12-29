export interface VersionGuard {
  /**
   * Accepts an incoming state version if it is >= the last accepted version.
   * For strict monotonic updates (ignoring equal versions), pass strict: true.
   */
  accept: (version: number, options?: { strict?: boolean }) => boolean;
  /** Captures the current request epoch so async callers can detect staleness. */
  captureEpoch: () => number;
  /** Returns true if the given epoch is still the active epoch. */
  isCurrentEpoch: (epoch: number) => boolean;
  /** Resets version tracking and advances the epoch (e.g., on session switch). */
  reset: () => void;
  /** Returns the last accepted version (-1 before any accepted update). */
  getLastVersion: () => number;
}

/**
 * Guards UI state against stale HTTP snapshots overwriting fresher Socket.IO
 * or newer HTTP responses, and isolates epochs across session/route switches.
 */
export function createVersionGuard(): VersionGuard {
  let lastVersion = -1;
  let epoch = 0;

  return {
    accept(version: number, options?: { strict?: boolean }): boolean {
      if (typeof version !== "number" || Number.isNaN(version)) return false;
      const isStale = options?.strict
        ? version <= lastVersion
        : version < lastVersion;
      if (isStale) return false;
      lastVersion = version;
      return true;
    },
    captureEpoch: () => epoch,
    isCurrentEpoch: (captured: number) => captured === epoch,
    reset() {
      lastVersion = -1;
      epoch += 1;
    },
    getLastVersion: () => lastVersion,
  };
}
