export interface SerializedPollerOptions {
  /** Base interval in milliseconds between completed polls. */
  intervalMs: number;
  /** Maximum backoff delay in milliseconds after consecutive failures. */
  maxBackoffMs?: number;
  /** Multiplier applied on each consecutive failure (default: 2). */
  backoffMultiplier?: number;
  /** Whether to fire the first poll immediately when started (default: true). */
  immediate?: boolean;
  /** Optional error hook; must not throw. */
  onError?: (error: unknown, consecutiveFailures: number) => void;
}

export interface SerializedPoller {
  start: () => void;
  stop: () => void;
  trigger: () => Promise<void>;
  isRunning: () => boolean;
  isInFlight: () => boolean;
  getConsecutiveFailures: () => number;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return (error as { name?: unknown }).name === "AbortError";
}

/**
 * Browser-safe serialized poller:
 * - Guarantees at most ONE in-flight request at any time (zero overlap).
 * - Creates and propagates an AbortSignal to the task.
 * - Aborts any in-flight request on stop() (unmount / session switch).
 * - Applies bounded exponential backoff on transient failures.
 * - Does NOT pause active stage/remote polling on tab visibility loss.
 */
export function createSerializedPoller(
  task: (signal: AbortSignal) => Promise<void>,
  options: SerializedPollerOptions,
): SerializedPoller {
  const intervalMs = Math.max(50, options.intervalMs);
  const maxBackoffMs = Math.max(
    intervalMs,
    options.maxBackoffMs ?? intervalMs * 8,
  );
  const backoffMultiplier = options.backoffMultiplier ?? 2;
  const immediate = options.immediate ?? true;

  let running = false;
  let inFlight = false;
  let consecutiveFailures = 0;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let runEpoch = 0;

  const clearTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const nextDelayMs = () => {
    if (consecutiveFailures === 0) return intervalMs;
    const scaled =
      intervalMs * Math.pow(backoffMultiplier, consecutiveFailures);
    return Math.min(maxBackoffMs, scaled);
  };

  const scheduleNext = (expectedEpoch: number) => {
    if (!running || expectedEpoch !== runEpoch) return;
    clearTimer();
    timerId = setTimeout(() => {
      void executeTick(expectedEpoch);
    }, nextDelayMs());
  };

  const executeTick = async (expectedEpoch: number): Promise<void> => {
    if (inFlight || !running || expectedEpoch !== runEpoch) return;
    clearTimer();
    inFlight = true;
    const currentController = new AbortController();
    controller = currentController;

    try {
      await task(currentController.signal);
      if (expectedEpoch === runEpoch && !currentController.signal.aborted) {
        consecutiveFailures = 0;
      }
    } catch (error) {
      if (
        expectedEpoch === runEpoch &&
        !currentController.signal.aborted &&
        !isAbortError(error)
      ) {
        consecutiveFailures += 1;
        options.onError?.(error, consecutiveFailures);
      }
    } finally {
      if (controller === currentController) {
        controller = null;
      }
      inFlight = false;
      if (running && expectedEpoch === runEpoch) {
        scheduleNext(expectedEpoch);
      }
    }
  };

  return {
    start() {
      if (running) return;
      running = true;
      const expectedEpoch = ++runEpoch;
      if (immediate) {
        void executeTick(expectedEpoch);
      } else {
        scheduleNext(expectedEpoch);
      }
    },
    stop() {
      running = false;
      runEpoch += 1;
      clearTimer();
      if (controller) {
        controller.abort();
        controller = null;
      }
    },
    async trigger() {
      if (!running || inFlight) return;
      await executeTick(runEpoch);
    },
    isRunning: () => running,
    isInFlight: () => inFlight,
    getConsecutiveFailures: () => consecutiveFailures,
  };
}
