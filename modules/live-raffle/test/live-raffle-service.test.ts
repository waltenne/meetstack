import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@meetstack/core";
import { RedisCache, RaffleCodeCollisionError } from "@meetstack/core/server";
import { InMemoryLiveRaffleRepository } from "../src/infrastructure/in-memory-live-raffle-repository.js";
import { LiveRaffleService } from "../src/application/live-raffle-service.js";

function setup() {
  let now = Date.now();
  const repository = new InMemoryLiveRaffleRepository(
    new InMemorySessionStore(),
    () => now,
  );
  const cache = new RedisCache();
  return {
    repository,
    service: new LiveRaffleService(repository, cache),
    advance: () => {
      now += 5001;
    },
  };
}

describe("LiveRaffleService", () => {
  it("retries public code collisions but propagates database failures", async () => {
    const { service, repository } = setup();
    const create = vi
      .spyOn(repository, "createSession")
      .mockRejectedValueOnce(new RaffleCodeCollisionError("collision"));
    await expect(service.create({ title: "Meetup" })).resolves.toHaveProperty(
      "code",
    );
    expect(create).toHaveBeenCalledTimes(2);
    create.mockRejectedValueOnce(new Error("Database offline"));
    await expect(service.create({ title: "Meetup" })).rejects.toThrow(
      "Database offline",
    );
    expect(create).toHaveBeenCalledTimes(3);
  });
  it("stores only a token hash, rejects missing/foreign tokens and keeps public DTOs clean", async () => {
    const { service, repository } = setup();
    const first = await service.create({ title: "Meetup" });
    const other = await service.create({ title: "Other meetup" });
    expect(first.hostToken).toMatch(/^[a-f0-9]{64}$/);
    expect(first.hostToken).not.toBe(other.hostToken);
    expect(await repository.getHostTokenHash(first.id)).toBe(
      createHash("sha256").update(first.hostToken).digest("hex"),
    );
    await expect(service.authorize(first.code)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(
      service.authorize(first.code, other.hostToken),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await service.authorize(first.code, first.hostToken)).toHaveProperty(
      "id",
      first.id,
    );
    const publicState = await service.publicState(first.code);
    expect(publicState).not.toHaveProperty("hostTokenHash");
    expect(publicState).not.toHaveProperty("hostToken");
  });

  it("deduplicates concurrent names/phones and invalidates cached public counts", async () => {
    const { service } = setup();
    const session = await service.create({ title: "Meetup" });
    expect((await service.publicState(session.code)).totalParticipants).toBe(0);
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        service.register(session.code, {
          name: "  Ana   Maria ",
          phone: "+55 (11) 99999-1234",
        }),
      ),
    );
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(new Set(results.map((result) => result.id)).size).toBe(1);
    expect((await service.publicState(session.code)).totalParticipants).toBe(1);
    expect(
      await service.register(session.code, {
        name: "Another name",
        phone: "5511999991234",
      }),
    ).toMatchObject({ id: results[0]!.id, created: false });
    expect(
      await service.register(session.code, { name: "ana maria" }),
    ).toMatchObject({ id: results[0]!.id, created: false });
    expect(results[0]).not.toHaveProperty("phoneHash");
  });

  it("serializes draws, refuses early reveal and only publishes revealed winners", async () => {
    const { service, advance } = setup();
    const session = await service.create({ title: "Meetup" });
    const participant = await service.register(session.code, { name: "Alice" });
    await service.registration(session.code, session.hostToken, {
      state: "closed",
    });
    await expect(
      service.register(session.code, { name: "Bob" }),
    ).rejects.toThrow("closed");
    const draws = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        service.draw(session.code, session.hostToken, {
          roundNumber: 1,
          count: 1,
        }),
      ),
    );
    expect(
      draws.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(await service.history(session.code)).toEqual({ rounds: [] });
    expect(await service.result(session.code, participant.id)).toMatchObject({
      hasWon: false,
      rounds: [],
    });
    expect(
      await service.admin(session.code, session.hostToken),
    ).not.toHaveProperty("winnerParticipantIds");
    await expect(
      service.reveal(session.code, session.hostToken, { roundNumber: 1 }),
    ).rejects.toThrow("yet");
    await expect(
      service.registration(session.code, session.hostToken, { state: "open" }),
    ).rejects.toThrow();
    advance();
    const revealed = await service.reveal(session.code, session.hostToken, {
      roundNumber: 1,
    });
    expect(revealed.winners).toEqual([{ id: participant.id, name: "Alice" }]);
    expect(
      await service.reveal(session.code, session.hostToken, { roundNumber: 1 }),
    ).toEqual(revealed);
    expect(await service.result(session.code, participant.id)).toMatchObject({
      hasWon: true,
    });
    expect((await service.history(session.code)).rounds).toHaveLength(1);
    await expect(
      service.draw(session.code, session.hostToken, {
        roundNumber: 2,
        count: 1,
      }),
    ).rejects.toThrow("eligible");
  });
  it("runs host operations for a trusted server-side owner without the token", async () => {
    const { service, advance } = setup();
    const session = await service.create({ title: "Race" });
    const host = service.trustedHost();
    const participant = await service.register(session.code, { name: "Ana" });

    const closed = await host.registration(session.code, { state: "closed" });
    expect(closed.registrationsOpen).toBe(false);
    await expect(
      service.register(session.code, { name: "Bob" }),
    ).rejects.toThrow("closed");

    await host.draw(session.code, { roundNumber: 1, count: 1 });
    const admin = await host.admin(session.code);
    expect(admin).toMatchObject({ code: session.code, rounds: [] });
    expect(admin).not.toHaveProperty("winnerParticipantIds");
    await expect(host.reveal(session.code, { roundNumber: 1 })).rejects.toThrow(
      "yet",
    );
    advance();
    const revealed = await host.reveal(session.code, { roundNumber: 1 });
    expect(revealed.winners).toEqual([{ id: participant.id, name: "Ana" }]);

    // The token-checked API is unchanged.
    await expect(service.admin(session.code)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(
      service.admin(session.code, "0".repeat(64)),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("validates trusted host input and unknown codes like the token API", async () => {
    const { service } = setup();
    const session = await service.create({ title: "Race" });
    const host = service.trustedHost();
    await expect(
      host.registration(session.code, { state: "maybe" }),
    ).rejects.toThrow();
    await expect(host.admin("ZZZZZZ")).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
