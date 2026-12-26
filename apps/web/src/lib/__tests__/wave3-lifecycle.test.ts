import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  invalidateAuthSession,
  resolveAuthSession,
} from "../auth-bootstrap.js";
import { classifyLocalAvailability } from "../connectivity-state.js";

describe("Wave 3 Auth Bootstrap & Local Availability", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    invalidateAuthSession();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("deduplicates concurrent /api/auth/me requests into a single network call", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({
          user: { id: "u-1", email: "admin@example.test", name: "Admin" },
          csrfToken: "csrf-1",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const [a, b, c] = await Promise.all([
      resolveAuthSession(),
      resolveAuthSession(),
      resolveAuthSession(),
    ]);

    expect(calls).toBe(1);
    expect(a.status).toBe("authenticated");
    expect(b.user?.id).toBe("u-1");
    expect(c.csrfToken).toBe("csrf-1");
  });

  it("distinguishes unauthenticated vs session_expired on HTTP 401", async () => {
    globalThis.fetch = vi.fn(
      async () => new Response(null, { status: 401 }),
    ) as typeof fetch;

    const first = await resolveAuthSession({ force: true });
    expect(first.status).toBe("unauthenticated");

    // Simulate a successful login followed by expiration
    globalThis.fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ user: { id: "u-2", email: "a@b.test" } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    ) as typeof fetch;
    const authed = await resolveAuthSession({ force: true });
    expect(authed.status).toBe("authenticated");

    globalThis.fetch = vi.fn(
      async () => new Response(null, { status: 401 }),
    ) as typeof fetch;
    const expired = await resolveAuthSession({ force: true });
    expect(expired.status).toBe("session_expired");
  });

  it("discards in-flight auth result if invalidated during logout", async () => {
    let resolveFetch!: (res: Response) => void;
    globalThis.fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    ) as typeof fetch;

    const pending = resolveAuthSession();
    invalidateAuthSession();
    resolveFetch(
      new Response(JSON.stringify({ user: { id: "u-stale" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await pending;
    expect(result.status).toBe("unauthenticated");
    expect(result.user).toBeNull();
  });

  it("preserves Local-First when external internet is offline but LAN server is reachable", () => {
    const snap = classifyLocalAvailability({
      browserOnline: false,
      localServerReachable: true,
      authStatus: "authenticated",
    });
    expect(snap.state).toBe("offline_external_lan_available");

    const down = classifyLocalAvailability({
      browserOnline: true,
      localServerReachable: false,
      authStatus: "server_unavailable",
    });
    expect(down.state).toBe("server_unavailable");
  });

  it("shares settled bootstrap result across sequential consumers and simulated StrictMode abort/remount", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({
          user: {
            id: "u-strict",
            email: "strict@example.test",
            name: "Strict",
          },
          csrfToken: "csrf-strict",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const firstController = new AbortController();
    const firstMount = resolveAuthSession({ signal: firstController.signal });
    // Simulate React StrictMode unmount aborting the first caller
    firstController.abort();
    await expect(firstMount).rejects.toMatchObject({ name: "AbortError" });

    // Remount joins the still-running shared request without issuing a second fetch
    const secondMount = await resolveAuthSession();
    expect(secondMount.status).toBe("authenticated");
    expect(secondMount.user?.id).toBe("u-strict");

    // Subsequent consumer inside the same bootstrap cycle reuses the settled cache
    const sequential = await resolveAuthSession();
    expect(sequential.status).toBe("authenticated");
    expect(sequential.user?.id).toBe("u-strict");
    expect(calls).toBe(1);
  });

  it("recovers from server_unavailable after invalidation or force refresh", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new TypeError("Failed to fetch");
      }
      return new Response(
        JSON.stringify({
          user: { id: "u-recovered", email: "rec@example.test" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const offline = await resolveAuthSession();
    expect(offline.status).toBe("server_unavailable");
    expect(calls).toBe(1);

    // Still cached inside the same bootstrap cycle without invalidation
    const stillCached = await resolveAuthSession();
    expect(stillCached.status).toBe("server_unavailable");
    expect(calls).toBe(1);

    // Connectivity recovery invalidates and re-resolves
    invalidateAuthSession();
    const recovered = await resolveAuthSession();
    expect(recovered.status).toBe("authenticated");
    expect(recovered.user?.id).toBe("u-recovered");
    expect(calls).toBe(2);
  });

  it("isolates settled cache by workspaceId and invalidates per workspace", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn(async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          user: { id: `u-${calls}`, email: `u${calls}@example.test` },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const wsA = await resolveAuthSession({ workspaceId: "ws-a" });
    const wsB = await resolveAuthSession({ workspaceId: "ws-b" });
    expect(wsA.user?.id).toBe("u-1");
    expect(wsB.user?.id).toBe("u-2");
    expect(calls).toBe(2);

    // Invalidating ws-a clears ws-a cache
    invalidateAuthSession("ws-a");
    const wsAAfter = await resolveAuthSession({ workspaceId: "ws-a" });
    expect(wsAAfter.user?.id).toBe("u-3");
    expect(calls).toBe(3);
  });
});
