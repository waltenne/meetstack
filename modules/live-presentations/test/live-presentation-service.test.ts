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

  it("adds an entrance slide only to raster imports without shifting source slides", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck({
      ...input,
      slides: [
        {
          ...input.slides[0],
          imageUrl: "/api/presentations/decks/deck/slides/slide/image",
        },
      ],
    });
    const session = await service.createSession(deck.id, deck.hostToken);

    expect((await service.publicState(session.code)).currentSlide.title).toBe(
      "Acesso à Sessão",
    );
    const navigated = await service.navigate(
      session.code,
      { slideIndex: 1 },
      session.hostToken,
    );
    expect(navigated.currentSlide.title).toBe("One");
    expect(navigated.speakerNotes).toBe("private");
    expect((await service.publicState(session.code)).currentSlide.title).toBe(
      "One",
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

  it("syncs custom speaker links to active session and exposes only released links publicly", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck(input);
    const session = await service.createSession(deck.id, deck.hostToken);

    const synced = await service.releaseLink(
      session.code,
      {
        action: "sync",
        links: [
          {
            id: "lnk-1",
            title: "GitHub",
            url: "https://github.com/meetstack",
            released: true,
          },
          {
            id: "lnk-2",
            title: "Draft Material",
            url: "https://example.com/draft",
            released: false,
          },
        ],
      },
      session.hostToken,
    );

    expect(synced.activeLinks).toHaveLength(1);
    expect(synced.activeLinks[0]?.title).toBe("GitHub");

    const pub = await service.publicState(session.code);
    expect(pub.activeLinks).toHaveLength(1);
    expect(pub.activeLinks[0]?.url).toBe("https://github.com/meetstack");

    const pubDeck = await service.publicDeck(session.code);
    expect(pubDeck.links).toHaveLength(1);
    expect(pubDeck.links[0]?.id).toBe("lnk-1");
  });

  it("blocks publicDeck access and marks isPresenting false once a session ends", async () => {
    const service = new LivePresentationService(
      new InMemoryPresentationRepository(),
    );
    const deck = await service.createDeck(input);
    const session = await service.createSession(deck.id, deck.hostToken);

    await service.end(session.code, session.hostToken);

    const pub = await service.publicState(session.code);
    expect(pub.isPresenting).toBe(false);
    await expect(service.publicDeck(session.code)).rejects.toThrow(
      /encerrada/i,
    );
  });

  describe("poll voter ids", () => {
    async function openPoll() {
      const service = new LivePresentationService(
        new InMemoryPresentationRepository(),
      );
      const deck = await service.createDeck(input);
      const session = await service.createSession(deck.id, deck.hostToken);
      await service.togglePoll(session.code, { open: true }, session.hostToken);
      const poll = async () => (await service.publicState(session.code)).poll;
      return { service, deck, session, poll };
    }

    it("counts one vote per issued voter id and moves it when the choice changes", async () => {
      const { service, session, poll } = await openPoll();
      const { voterId } = await service.issuePollVoter(session.code);
      expect(voterId).toMatch(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);

      await service.votePoll(session.code, { choice: "up", cid: voterId });
      await service.votePoll(session.code, { choice: "up", cid: voterId });
      expect(await poll()).toMatchObject({ up: 1, down: 0 });

      await service.votePoll(session.code, { choice: "down", cid: voterId });
      expect(await poll()).toMatchObject({ up: 0, down: 1 });

      const other = await service.issuePollVoter(session.code);
      expect(other.voterId).not.toBe(voterId);
      await service.votePoll(session.code, {
        choice: "up",
        cid: other.voterId,
      });
      expect(await poll()).toMatchObject({ up: 1, down: 1 });
    });

    it("rejects votes without a voter id issued for this session", async () => {
      const { service, session, poll } = await openPoll();
      const { voterId } = await service.issuePollVoter(session.code);
      const [nonce, signature] = voterId.split(".") as [string, string];
      const flipped = `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`;
      const otherSession = await openPoll();
      const foreign = await otherSession.service.issuePollVoter(
        otherSession.session.code,
      );

      for (const cid of [
        undefined,
        "aud_legacy123",
        `${nonce}.${flipped}`,
        `${"A".repeat(22)}.${signature}`,
        foreign.voterId,
      ]) {
        await expect(
          service.votePoll(session.code, { choice: "up", cid }),
        ).rejects.toMatchObject({ statusCode: 403 });
      }
      expect(await poll()).toMatchObject({ up: 0, down: 0 });
    });

    it("does not accept a voter id from an earlier session with the same deck", async () => {
      const { service, deck, session } = await openPoll();
      const { voterId } = await service.issuePollVoter(session.code);
      const next = await service.createSession(deck.id, deck.hostToken);
      await service.togglePoll(next.code, { open: true }, next.hostToken);
      await expect(
        service.votePoll(next.code, { choice: "up", cid: voterId }),
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("refuses to issue voter ids for unknown sessions", async () => {
      const { service } = await openPoll();
      await expect(service.issuePollVoter("ZZZZZZ")).rejects.toThrow(
        /não encontrada/i,
      );
    });
  });
});
