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
});
