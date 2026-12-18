import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  PresentationDeckSchema,
  PresentationSessionStateSchema,
} from "@meetstack/contracts";
import { createDatabase } from "../src/db/client.js";
import { sessions, presentationDecks } from "../src/db/schema.js";
import { InMemoryPresentationRepository } from "../src/repositories/in-memory-presentation-repository.js";
import { PostgresPresentationRepository } from "../src/repositories/postgres-presentation-repository.js";
import {
  PresentationCodeCollisionError,
  type PresentationPersistence,
  type StoredPresentationSession,
} from "../src/presentation-persistence.js";

const database = process.env.MEETSTACK_TEST_DATABASE_URL
  ? createDatabase({
      connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
    })
  : undefined;
const created: StoredPresentationSession[] = [];
afterAll(async () => {
  if (!database) return;
  for (const record of created) {
    await database.db
      .delete(sessions)
      .where(eq(sessions.id, record.session.id));
    await database.db
      .delete(presentationDecks)
      .where(eq(presentationDecks.id, record.deck.id));
  }
  await database.close();
});

function contract(
  name: string,
  factory: () => PresentationPersistence,
  skip = false,
) {
  describe.skipIf(skip)(name, () => {
    async function setup() {
      const repository = factory();
      const now = new Date().toISOString();
      const deck = PresentationDeckSchema.parse({
        id: randomUUID(),
        title: "Deck test",
        slides: [
          { id: "one", order: 0, title: "First", notes: "Private notes" },
        ],
        createdAt: now,
        updatedAt: now,
      });
      const record: StoredPresentationSession = {
        session: {
          id: randomUUID(),
          publicCode: randomBytes(3).toString("hex").toUpperCase(),
          toolId: "live-presentations",
          status: "active",
          version: 1,
          createdAt: now,
        },
        deck,
        hostTokenHash: randomBytes(32).toString("hex"),
        timerStartedAt: null,
        state: PresentationSessionStateSchema.parse({
          code: "TESTAB",
          deckId: deck.id,
          title: deck.title,
          author: deck.author,
          currentSlideIndex: 0,
          currentStepIndex: 0,
          totalSlides: 1,
          slidesCount: 1,
          currentSlide: deck.slides[0],
        }),
      };
      record.state.code = record.session.publicCode;
      created.push(record);
      await repository.createDeck({
        deck,
        hostTokenHash: record.hostTokenHash,
      });
      await repository.createSession(record);
      return { repository, record };
    }

    it("serializes parallel mutations without losing increments", async () => {
      const { repository, record } = await setup();
      await Promise.all(
        Array.from({ length: 20 }, () =>
          repository.mutateSession(record.session.publicCode, (stored) => {
            stored.state.reactions["👏"] =
              (stored.state.reactions["👏"] ?? 0) + 1;
          }),
        ),
      );
      const stored = await repository.getSession(record.session.publicCode);
      expect(stored?.state.reactions["👏"]).toBe(20);
      expect(stored?.session.version).toBe(21);
      // 20 serialized commits, each one fsynced by PostgreSQL.
    }, 30_000);

    it("rolls back failed callbacks and keeps session deck independent from edits", async () => {
      const { repository, record } = await setup();
      await expect(
        repository.mutateSession(record.session.publicCode, (stored) => {
          stored.state.isBlackout = true;
          throw new Error("Rejected command");
        }),
      ).rejects.toThrow("Rejected command");
      expect(
        (await repository.getSession(record.session.publicCode))?.state
          .isBlackout,
      ).toBe(false);
      await repository.updateDeck(record.deck.id, (stored) => {
        stored.deck.title = "Updated title";
      });
      expect((await repository.getDeck(record.deck.id))?.deck.title).toBe(
        "Updated title",
      );
      expect(
        (await repository.getSession(record.session.publicCode))?.deck.title,
      ).toBe("Deck test");
      expect(
        (await repository.getSession(record.session.publicCode))?.deck.slides[0]
          ?.notes,
      ).toBe("Private notes");
    });

    it("rejects duplicate codes without overwriting the original", async () => {
      const { repository, record } = await setup();
      await expect(
        repository.createSession({
          ...record,
          session: { ...record.session, id: randomUUID() },
        }),
      ).rejects.toBeInstanceOf(PresentationCodeCollisionError);
      expect(
        (await repository.getSession(record.session.publicCode))?.session.id,
      ).toBe(record.session.id);
    });
  });
}

contract(
  "In-memory presentation persistence",
  () => new InMemoryPresentationRepository(),
);
contract(
  "PostgreSQL presentation persistence",
  () => new PostgresPresentationRepository(database!.db),
  !database,
);
