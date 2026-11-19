import { describe, expect, it } from "vitest";
import { InMemoryPresentationRepository } from "@meetstack/core/server";
import { LivePresentationService } from "../src/application/live-presentation-service.js";

const input = {
  title: "Presentation",
  slides: [{ id: "slide", order: 0, title: "One", notes: "private" }],
};

describe("Live presentation service", () => {
  it("stores hashes and never returns credentials or notes through public projections", async () => {
    const repository = new InMemoryPresentationRepository();
    const service = new LivePresentationService(repository);
    const deck = await service.createDeck(input);
    expect((await repository.getDeck(deck.id))?.hostTokenHash).not.toBe(
      deck.hostToken,
    );
    const session = await service.createSession(deck.id, deck.hostToken);
    expect(session.hostToken).not.toBe(deck.hostToken);
    await expect(
      service.authorize(session.code, deck.hostToken),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(JSON.stringify(await service.publicState(session.code))).not.toMatch(
      /private|speakerNotes|hostToken/,
    );
    expect(JSON.stringify(await service.publicDeck(session.code))).not.toMatch(
      /private|notes|hostToken/,
    );
    expect(
      (await service.admin(session.code, session.hostToken)).speakerNotes,
    ).toBe("private");
  });

  it("rejects unsafe links and duplicate slide identifiers without storing decks", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    await expect(
      service.createDeck({
        ...input,
        slides: [input.slides[0], input.slides[0]],
      }),
    ).rejects.toThrow("duplicados");
    for (const url of [
      "javascript:alert(1)",
      "https://user:password@example.com",
    ]) {
      await expect(
        service.createDeck({
          ...input,
          links: [{ id: "link", title: "Link", url }],
        }),
      ).rejects.toThrow("URL inválida");
    }
  });

  it("keeps an active deck snapshot stable while its source is edited", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck(input);
    const session = await service.createSession(deck.id, deck.hostToken);
    await service.updateDeck(
      deck.id,
      { slides: [{ id: "new", order: 0, title: "Changed" }] },
      deck.hostToken,
    );
    expect((await service.publicState(session.code)).currentSlide.title).toBe(
      "One",
    );
    const next = await service.createSession(deck.id, deck.hostToken);
    expect((await service.publicState(next.code)).currentSlide.title).toBe(
      "Changed",
    );
  });

  it("uses the server clock and preserves concurrent reaction totals", async () => {
    let now = Date.now();
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
      () => now,
    );
    const deck = await service.createDeck(input);
    const session = await service.createSession(deck.id, deck.hostToken);
    await service.timer(
      session.code,
      { action: "start", elapsedSeconds: 9000 },
      session.hostToken,
    );
    now += 7200;
    expect((await service.publicState(session.code)).elapsedSeconds).toBe(7);
    await service.timer(session.code, { action: "pause" }, session.hostToken);
    now += 9000;
    expect((await service.publicState(session.code)).elapsedSeconds).toBe(7);
    await Promise.all(
      Array.from({ length: 60 }, () =>
        service.react(session.code, { emoji: "👏" }),
      ),
    );
    const state = await service.publicState(session.code);
    expect(state.reactions["👏"]).toBe(60);
    expect(state.recentReactions).toHaveLength(50);
    await service.timer(session.code, { action: "reset" }, session.hostToken);
    expect((await service.publicState(session.code)).elapsedSeconds).toBe(0);
  });
});
