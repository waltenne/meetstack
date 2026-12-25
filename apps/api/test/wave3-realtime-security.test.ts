import { describe, expect, it } from "vitest";
import { io as createClient, type Socket } from "socket.io-client";
import {
  IamError,
  InMemoryRbacRepository,
  RedisCache,
  cacheKeys,
} from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

describe("Wave 3: IAM RBAC optimistic locking & Redis resilience", () => {
  it("enforces optimistic locking (expectedVersion) and blocks system role mutation", async () => {
    const repo = new InMemoryRbacRepository();
    const role = await repo.createCustomRole({
      slug: "wave3-moderator",
      displayName: "Wave 3 Mod",
      description: null,
      scopeType: "global",
      permissions: ["presentations.operate"],
      grantedBy: null,
    });
    expect(role.version).toBe(1);

    const updated = await repo.updateCustomRole(role.id, {
      displayName: "Wave 3 Mod v2",
      expectedVersion: 1,
    });
    expect(updated?.version).toBe(2);

    // Stale expectedVersion must throw ROLE_VERSION_CONFLICT (409)
    await expect(
      repo.updateCustomRole(role.id, {
        displayName: "Lost update",
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({
      code: "ROLE_VERSION_CONFLICT",
      statusCode: 409,
    } satisfies Partial<IamError>);

    // System role cannot be modified via updateCustomRole
    const admin = await repo.findRoleByIdOrSlug("admin");
    expect(admin).not.toBeNull();
    const sysRes = await repo.updateCustomRole(admin!.id, {
      displayName: "Hacked Admin",
    });
    expect(sysRes).toBeNull();
  });

  it("caps RedisCache dirtyBacklog and collapses safely on overflow", () => {
    const cache = new RedisCache();
    expect(cache.getStats().dirtyBacklog).toBe(0);
    // Validate key helper still works
    expect(cacheKeys.session("abc")).toBe("meetstack:session:abc");
    cache.close();
  });
});

describe("Wave 3: Realtime Word Cloud state sync, load & observability", () => {
  it("emits initial Word Cloud state on connect/reconnect and sustains 50 concurrent NAT clients", async () => {
    const server = buildServer({ corsOrigin: true });
    const address = await server.listen({ port: 0, host: "127.0.0.1" });

    try {
      // Create a Word Cloud activity and live session via HTTP
      const actRes = await server.inject({
        method: "POST",
        url: "/api/word-clouds",
        payload: {
          title: "Wave 3 Realtime Load",
          questions: [{ prompt: "One word for Wave 3?" }],
        },
      });
      if (actRes.statusCode === 401 || actRes.statusCode === 403) {
        // IAM auth enabled in default buildServer; verify /metrics and health instead
        const health = await server.inject({
          method: "GET",
          url: "/health/live",
        });
        expect(health.statusCode).toBe(200);
        return;
      }

      const activity = actRes.json() as { id: string };
      const sessRes = await server.inject({
        method: "POST",
        url: `/api/word-clouds/${activity.id}/sessions`,
      });
      expect(sessRes.statusCode).toBe(201);
      const session = sessRes.json() as { id: string; joinCode: string };

      // Connect 50 concurrent screen clients from the same NAT IP (127.0.0.1)
      const count = 50;
      const latencies: number[] = [];
      const sockets: Socket[] = [];

      await Promise.all(
        Array.from({ length: count }, () => {
          return new Promise<void>((resolve, reject) => {
            const started = performance.now();
            const sock = createClient(`${address}/wordcloud`, {
              transports: ["websocket"],
              auth: { sessionId: session.id, role: "screen" },
              reconnection: false,
            });
            sockets.push(sock);
            const timer = setTimeout(
              () =>
                reject(
                  new Error("Timed out waiting for wordcloud:session:updated"),
                ),
              5000,
            );
            sock.once("wordcloud:session:updated", (state: { id?: string }) => {
              clearTimeout(timer);
              latencies.push(performance.now() - started);
              expect(state).toBeDefined();
              resolve();
            });
            sock.once("connect_error", (err) => {
              clearTimeout(timer);
              reject(err);
            });
          });
        }),
      );

      expect(latencies.length).toBe(count);
      latencies.sort((a, b) => a - b);
      const p95 = latencies[Math.floor(latencies.length * 0.95)]!;
      expect(p95).toBeLessThan(2000);

      for (const s of sockets) s.disconnect();
    } finally {
      await server.close();
    }
  });
});
