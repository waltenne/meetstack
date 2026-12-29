import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  createRequestDeduplicator,
  createSerializedPoller,
  createVersionGuard,
} from "../src/index.js";

describe("Data Lifecycle Primitives (@meetstack/realtime)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("prevents overlapping polls and aborts in-flight request on stop()", async () => {
    let activeCalls = 0;
    let maxConcurrent = 0;
    const signals: AbortSignal[] = [];

    const poller = createSerializedPoller(
      async (signal) => {
        signals.push(signal);
        activeCalls += 1;
        maxConcurrent = Math.max(maxConcurrent, activeCalls);
        await new Promise<void>((resolve) => {
          const id = setTimeout(resolve, 500);
          signal.addEventListener("abort", () => {
            clearTimeout(id);
            resolve();
          });
        });
        activeCalls -= 1;
      },
      { intervalMs: 100 },
    );

    poller.start();
    expect(poller.isInFlight()).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(maxConcurrent).toBe(1);
    expect(signals.length).toBe(1);

    poller.stop();
    expect(signals[0]?.aborted).toBe(true);
    expect(poller.isRunning()).toBe(false);
    // Idempotent stop()
    poller.stop();
    expect(poller.isRunning()).toBe(false);
  });

  it("discards stale completion/error when transport ignores AbortSignal", async () => {
    const onError = vi.fn();
    let rejectInFlight!: (err: unknown) => void;

    const poller = createSerializedPoller(
      async () =>
        new Promise<void>((_, reject) => {
          rejectInFlight = reject;
        }),
      { intervalMs: 100, onError },
    );

    poller.start();
    expect(poller.isInFlight()).toBe(true);
    // Stop while transport does NOT listen to signal
    poller.stop();
    rejectInFlight(new Error("late failure after unmount"));
    await vi.advanceTimersByTimeAsync(50);

    expect(onError).not.toHaveBeenCalled();
    expect(poller.getConsecutiveFailures()).toBe(0);
    expect(poller.isRunning()).toBe(false);
  });

  it("applies bounded exponential backoff on failures and resets on success", async () => {
    let attempt = 0;
    const onError = vi.fn();

    const poller = createSerializedPoller(
      async () => {
        attempt += 1;
        if (attempt <= 2) {
          throw new Error(`fail-${attempt}`);
        }
      },
      { intervalMs: 100, maxBackoffMs: 500, onError },
    );

    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(poller.getConsecutiveFailures()).toBe(1);
    expect(onError).toHaveBeenCalledTimes(1);

    // Backoff after 1st failure = 200ms
    await vi.advanceTimersByTimeAsync(150);
    expect(attempt).toBe(1);
    await vi.advanceTimersByTimeAsync(60);
    expect(attempt).toBe(2);
    expect(poller.getConsecutiveFailures()).toBe(2);

    // Backoff after 2nd failure = 400ms
    await vi.advanceTimersByTimeAsync(410);
    expect(attempt).toBe(3);
    expect(poller.getConsecutiveFailures()).toBe(0);

    poller.stop();
  });

  it("deduplicates concurrent requests, handles sync throws, and isolates scoped invalidations", async () => {
    const dedup = createRequestDeduplicator();
    let calls = 0;
    let resolveFirst!: (val: string) => void;

    const p1 = dedup.run("user:a:/api/auth/me", () => {
      calls += 1;
      return new Promise<string>((resolve) => {
        resolveFirst = resolve;
      });
    });
    const p2 = dedup.run("user:a:/api/auth/me", async () => {
      calls += 1;
      return "should-not-run";
    });
    const pOtherUser = dedup.run("user:b:/api/auth/me", async () => "user-b");

    expect(calls).toBe(1);
    expect(await pOtherUser).toBe("user-b");
    expect(dedup.size()).toBe(1);

    // Invalidate user:a scope; a new call must not reuse the old promise
    dedup.invalidate("user:a:");
    expect(dedup.size()).toBe(0);

    const p3 = dedup.run("user:a:/api/auth/me", async () => {
      calls += 1;
      return "fresh";
    });
    expect(calls).toBe(2);

    resolveFirst("stale");
    expect(await p1).toBe("stale");
    expect(await p2).toBe("stale");
    expect(await p3).toBe("fresh");

    // Synchronous throw is converted into rejection and cleaned up
    await expect(
      dedup.run("sync:throw", () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(dedup.size()).toBe(0);
  });

  it("protects realtime state from obsolete HTTP snapshots and session switches", () => {
    const guard = createVersionGuard();
    const epoch1 = guard.captureEpoch();

    // Socket.IO pushes v5
    expect(guard.accept(5)).toBe(true);
    expect(guard.getLastVersion()).toBe(5);

    // Stale HTTP poll returns v4 -> rejected
    expect(guard.accept(4)).toBe(false);
    expect(guard.getLastVersion()).toBe(5);

    // Equal version allowed by default, rejected in strict mode
    expect(guard.accept(5)).toBe(true);
    expect(guard.accept(5, { strict: true })).toBe(false);

    // NaN rejected
    expect(guard.accept(Number.NaN)).toBe(false);

    // Session switch resets version and invalidates old epoch
    guard.reset();
    expect(guard.isCurrentEpoch(epoch1)).toBe(false);
    expect(guard.getLastVersion()).toBe(-1);
    expect(guard.accept(1)).toBe(true);
  });
});
