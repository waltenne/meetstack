import test from "node:test";
import assert from "node:assert/strict";
import { RedisCache } from "@meetstack/core/server";
import { PresentationPairingService } from "./presentation-pairing-service.js";

test("PresentationPairingService: issue, exchange, replay rejection, and concurrent consumption", async () => {
  const cache = new RedisCache();
  const service = new PresentationPairingService(cache);

  const issued = await service.issuePairingCode({
    sessionCode: "ABC123",
    workspaceId: "ws-1",
    issuerId: "user-1",
    ttlSeconds: 120,
  });

  assert.match(issued.pairingCode, /^[A-F0-9]{12}$/);
  assert.equal(issued.sessionCode, "ABC123");
  assert.equal(issued.scope, "remote:control");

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
  assert.equal(winners.length, 1);
  const remote = winners[0]!;
  assert.equal(remote.sessionCode, "ABC123");
  assert.equal(remote.scope, "remote:control");
  assert.match(remote.remoteToken, /^[a-f0-9]{64}$/);

  // Replay rejected
  const replay = await service.exchangePairingCode({
    sessionCode: "ABC123",
    pairingCode: issued.pairingCode,
  });
  assert.equal(replay, null);

  // Valid token verifies for its own session only
  assert.ok(await service.verifyRemoteToken("ABC123", remote.remoteToken));
  assert.equal(
    await service.verifyRemoteToken("XYZ789", remote.remoteToken),
    null,
  );

  // Revocation immediately invalidates the remote token
  await service.revokeAllForSession("ABC123");
  assert.equal(
    await service.verifyRemoteToken("ABC123", remote.remoteToken),
    null,
  );
  cache.close();
});

test("PresentationPairingService: rejects expired and malformed codes", async () => {
  let clock = 1_000_000;
  const cache = new RedisCache({ now: () => clock });
  const service = new PresentationPairingService(cache, { now: () => clock });

  const issued = await service.issuePairingCode({
    sessionCode: "DEF456",
    ttlSeconds: 30,
  });
  clock += 31_000;
  const expired = await service.exchangePairingCode({
    sessionCode: "DEF456",
    pairingCode: issued.pairingCode,
  });
  assert.equal(expired, null);

  const malformed = await service.exchangePairingCode({
    sessionCode: "DEF456",
    pairingCode: "not-a-valid-code!!!",
  });
  assert.equal(malformed, null);
  cache.close();
});

test("RedisCache.consumeOnce fails closed when a Redis client is configured and unreachable", async () => {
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
  await assert.rejects(
    () => cache.consumeOnce("meetstack:pair:ABC123:0000"),
    /Redis unavailable/i,
  );
  cache.close();
});
