import { describe, expect, it } from "vitest";
import { RedisCache } from "@meetstack/core/server";
import { PresentationPairingService } from "../src/presentation-pairing-service.js";

describe("PresentationPairingService", () => {
  it("handles issue, exchange, replay rejection, and concurrent consumption", async () => {
    const cache = new RedisCache();
    const service = new PresentationPairingService(cache);

    const issued = await service.issuePairingCode({
      sessionCode: "ABC123",
      workspaceId: "ws-1",
      issuerId: "user-1",
      ttlSeconds: 120,
    });

    expect(issued.pairingCode).toMatch(/^[A-F0-9]{12}$/);
    expect(issued.sessionCode).toBe("ABC123");
    expect(issued.scope).toBe("remote:control");

    // Concurrent consumption: exactly 1 succeeds, 1 fails
    const [r1, r2] = await Promise.all([
      service.exchangePairingCode({
        sessionCode: "ABC123",
        pairingCode: issued.pairingCode,
      }),
      service.exchangePairingCode({
        sessionCode: "ABC123",
        pairingCode: issued.pairingCode,
      }),
    ]);
    const winners = [r1, r2].filter(Boolean);
    expect(winners).toHaveLength(1);
    const remote = winners[0]!;
    expect(remote.sessionCode).toBe("ABC123");
    expect(remote.scope).toBe("remote:control");
    expect(remote.remoteToken).toMatch(/^[a-f0-9]{64}$/);

    // Replay rejected
    const replay = await service.exchangePairingCode({
      sessionCode: "ABC123",
      pairingCode: issued.pairingCode,
    });
    expect(replay).toBeNull();

    // Valid token verifies for its own session only
    expect(
      await service.verifyRemoteToken("ABC123", remote.remoteToken),
    ).toBeTruthy();
    expect(
      await service.verifyRemoteToken("XYZ789", remote.remoteToken),
    ).toBeNull();

    // Revocation immediately invalidates the remote token
    await service.revokeAllForSession("ABC123");
    expect(
      await service.verifyRemoteToken("ABC123", remote.remoteToken),
    ).toBeNull();
    cache.close();
  });

  it("rejects expired and malformed codes", async () => {
    let clock = 1_000_000;
    const cache = new RedisCache({ now: () => clock });
    const service = new PresentationPairingService(cache, {
      now: () => clock,
    });

    const issued = await service.issuePairingCode({
      sessionCode: "DEF456",
      ttlSeconds: 30,
    });
    clock += 31_000;
    const expired = await service.exchangePairingCode({
      sessionCode: "DEF456",
      pairingCode: issued.pairingCode,
    });
    expect(expired).toBeNull();

    const malformed = await service.exchangePairingCode({
      sessionCode: "DEF456",
      pairingCode: "not-a-valid-code!!!",
    });
    expect(malformed).toBeNull();
    cache.close();
  });

  it("RedisCache.consumeOnce fails closed when a Redis client is configured and unreachable", async () => {
    const failingClient = {
      status: "ready",
      on: () => failingClient,
      eval: async () => {
        throw new Error("ECONNREFUSED");
      },
      disconnect: () => undefined,
    };
    const cache = new RedisCache({
      client: failingClient as never,
    });
    await expect(
      cache.consumeOnce("meetstack:pair:ABC123:0000"),
    ).rejects.toThrow(/Redis unavailable/i);
    cache.close();
  });
});
