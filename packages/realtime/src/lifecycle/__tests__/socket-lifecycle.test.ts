import { describe, expect, it, vi } from "vitest";
import {
  buildResilientSocketOptions,
  createEventDeduplicator,
  createIdempotentActionGuard,
} from "../socket-lifecycle.js";

describe("buildResilientSocketOptions", () => {
  it("produces bounded exponential backoff with jitter and credentials", () => {
    const opts = buildResilientSocketOptions({
      auth: { code: "ABC", role: "host" },
    });
    expect(opts.path).toBe("/socket.io");
    expect(opts.transports).toEqual(["websocket", "polling"]);
    expect(opts.reconnection).toBe(true);
    expect(opts.reconnectionDelay).toBe(500);
    expect(opts.reconnectionDelayMax).toBe(10000);
    expect(opts.randomizationFactor).toBe(0.3);
    expect(opts.withCredentials).toBe(true);
    expect(opts.auth).toEqual({ code: "ABC", role: "host" });
  });

  it("allows overriding delay/attempts per module", () => {
    const opts = buildResilientSocketOptions({
      path: "/socket.io/",
      reconnectionAttempts: 20,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
    expect(opts.path).toBe("/socket.io/");
    expect(opts.reconnectionAttempts).toBe(20);
    expect(opts.reconnectionDelay).toBe(600);
    expect(opts.reconnectionDelayMax).toBe(4000);
  });
});

describe("createEventDeduplicator", () => {
  it("drops duplicate event keys and evicts oldest beyond maxEntries", () => {
    const dedup = createEventDeduplicator(2);
    expect(dedup.accept("e1")).toBe(true);
    expect(dedup.accept("e1")).toBe(false);
    expect(dedup.accept("e2")).toBe(true);
    expect(dedup.accept("e3")).toBe(true);
    expect(dedup.size()).toBe(2);
    // e1 was evicted, so it can be accepted again
    expect(dedup.accept("e1")).toBe(true);
    dedup.reset();
    expect(dedup.size()).toBe(0);
  });
});

describe("createIdempotentActionGuard", () => {
  it("prevents duplicate execution of concurrent or completed actions", async () => {
    const guard = createIdempotentActionGuard();
    const fn = vi.fn(async () => "ok");

    const first = await guard.run("vote:q1", fn);
    const second = await guard.run("vote:q1", fn);
    expect(first).toEqual({
      status: "executed",
      autoReplayAllowed: true,
      value: "ok",
    });
    expect(second).toEqual({
      status: "duplicate_skipped",
      autoReplayAllowed: true,
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not mark rejected operations as completed (no false confirmation)", async () => {
    const guard = createIdempotentActionGuard();
    const failFn = vi.fn(async () => {
      throw new Error("network down");
    });

    await expect(guard.run("submit:1", failFn)).rejects.toThrow("network down");
    expect(guard.isInFlight("submit:1")).toBe(false);

    const retryFn = vi.fn(async () => "confirmed");
    const retry = await guard.run("submit:1", retryFn);
    expect(retry).toEqual({
      status: "executed",
      autoReplayAllowed: true,
      value: "confirmed",
    });
  });

  it("disallows auto-replay for destructive operations", async () => {
    const guard = createIdempotentActionGuard();
    expect(guard.canAutoReplay({ destructive: true })).toBe(false);
    expect(guard.canAutoReplay({ destructive: false })).toBe(true);
    expect(guard.canAutoReplay()).toBe(true);
    const res = await guard.run("delete:1", async () => "deleted", {
      destructive: true,
    });
    expect(res).toEqual({
      status: "executed",
      autoReplayAllowed: false,
      value: "deleted",
    });
  });

  it("isolates reset generations so stale completions do not block a new session", async () => {
    const guard = createIdempotentActionGuard();
    let resolveOld!: (v: string) => void;
    const oldPromise = guard.run(
      "cmd:1",
      () =>
        new Promise<string>((resolve) => {
          resolveOld = resolve;
        }),
    );

    guard.reset();
    resolveOld("old");
    await oldPromise;

    const fresh = await guard.run("cmd:1", async () => "new");
    expect(fresh).toEqual({
      status: "executed",
      autoReplayAllowed: true,
      value: "new",
    });
  });

  it("preserves active in-flight entries when clear() is called", async () => {
    const guard = createIdempotentActionGuard();
    let resolvePending!: (v: string) => void;
    const pending = guard.run(
      "cmd:pending",
      () =>
        new Promise<string>((resolve) => {
          resolvePending = resolve;
        }),
    );

    guard.clear("cmd:pending");
    const duplicate = await guard.run("cmd:pending", async () => "dup");
    expect(duplicate).toEqual({
      status: "duplicate_skipped",
      autoReplayAllowed: true,
    });

    resolvePending("done");
    await pending;
  });
});

describe("createEventDeduplicator capacity validation", () => {
  it("falls back safely to default capacity for invalid values", () => {
    for (const invalid of [-1, 0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const dedup = createEventDeduplicator(invalid);
      expect(dedup.accept("k1")).toBe(true);
      expect(dedup.accept("k1")).toBe(false);
      expect(dedup.size()).toBe(1);
    }
  });
});
