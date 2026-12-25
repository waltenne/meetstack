import { and, eq, isNull, or, sql } from "drizzle-orm";
import {
  SessionSchema,
  PresentationDeckSchema,
  PresentationSessionStateSchema,
} from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import { presentationDecks, presentations, sessions } from "../db/schema.js";
import { SessionCodeConflictError } from "../errors.js";
import {
  PresentationCodeCollisionError,
  PresentationNotFoundError,
  type PresentationPersistence,
  type StoredPresentationDeck,
  type StoredPresentationSession,
} from "../presentation-persistence.js";
import { PostgresSessionRepository } from "./postgres-session-repository.js";

export class PostgresPresentationRepository implements PresentationPersistence {
  constructor(private readonly db: Database) {}

  async createDeck(record: StoredPresentationDeck): Promise<void> {
    const deck = PresentationDeckSchema.parse(record.deck);
    await this.db.insert(presentationDecks).values({
      id: deck.id,
      deck,
      hostTokenHash: record.hostTokenHash,
      createdAt: new Date(deck.createdAt),
      updatedAt: new Date(deck.updatedAt),
    });
  }

  async getDeck(id: string): Promise<StoredPresentationDeck | undefined> {
    const [row] = await this.db
      .select()
      .from(presentationDecks)
      .where(eq(presentationDecks.id, id));
    return row
      ? {
          deck: PresentationDeckSchema.parse(row.deck),
          hostTokenHash: row.hostTokenHash,
        }
      : undefined;
  }

  async updateDeck(
    id: string,
    update: (record: StoredPresentationDeck) => void,
  ): Promise<StoredPresentationDeck> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .select()
        .from(presentationDecks)
        .where(eq(presentationDecks.id, id))
        .for("update");
      if (!row) throw new PresentationNotFoundError("Deck not found");
      const record = {
        deck: PresentationDeckSchema.parse(row.deck),
        hostTokenHash: row.hostTokenHash,
      };
      update(record);
      record.deck = PresentationDeckSchema.parse(record.deck);
      await transaction
        .update(presentationDecks)
        .set({ deck: record.deck, updatedAt: new Date(record.deck.updatedAt) })
        .where(eq(presentationDecks.id, id));
      return record;
    });
  }

  private mutationValues(record: StoredPresentationSession) {
    const state = PresentationSessionStateSchema.parse(record.state);
    return {
      state,
      timerStartedAt:
        record.timerStartedAt === null ? null : new Date(record.timerStartedAt),
      currentSlideIndex: state.currentSlideIndex,
      totalSlides: state.totalSlides,
      isPresenting: state.isPresenting,
      reactionsCount: Object.values(state.reactions).reduce(
        (sum, count) => sum + count,
        0,
      ),
      updatedAt: new Date(),
    };
  }

  private values(record: StoredPresentationSession) {
    return {
      deckId: record.deck.id,
      deckSnapshot: PresentationDeckSchema.parse(record.deck),
      hostTokenHash: record.hostTokenHash,
      ...this.mutationValues(record),
    };
  }

  async createSession(record: StoredPresentationSession): Promise<void> {
    try {
      await this.db.transaction(async (transaction) => {
        await new PostgresSessionRepository(transaction).save(record.session);
        await transaction
          .insert(presentations)
          .values({ sessionId: record.session.id, ...this.values(record) });
      });
    } catch (error) {
      if (error instanceof SessionCodeConflictError) {
        throw new PresentationCodeCollisionError("Session code already exists");
      }
      const cause = (
        error as { cause?: { code?: string; constraint?: string } }
      ).cause;
      if (
        cause?.code === "23505" &&
        cause.constraint === "sessions_code_unique"
      )
        throw new PresentationCodeCollisionError("Session code already exists");
      throw error;
    }
  }

  private condition(code: string) {
    return and(
      eq(sessions.code, code),
      eq(sessions.toolId, "live-presentations"),
      or(isNull(sessions.expiresAt), sql`${sessions.expiresAt} > now()`),
    );
  }

  private record(row: {
    sessions: typeof sessions.$inferSelect;
    presentations: typeof presentations.$inferSelect;
  }): StoredPresentationSession | undefined {
    const parent = row.sessions;
    const presentation = row.presentations;
    if (
      !presentation.state ||
      !presentation.deckSnapshot ||
      !presentation.hostTokenHash
    )
      return undefined;
    return {
      session: SessionSchema.parse({
        id: parent.id,
        publicCode: parent.code,
        toolId: parent.toolId,
        status: parent.status,
        version: parent.version,
        createdAt: parent.createdAt.toISOString(),
        expiresAt: parent.expiresAt?.toISOString(),
        metadata: parent.config ?? undefined,
      }),
      deck: PresentationDeckSchema.parse(presentation.deckSnapshot),
      state: PresentationSessionStateSchema.parse(presentation.state),
      hostTokenHash: presentation.hostTokenHash,
      timerStartedAt: presentation.timerStartedAt?.getTime() ?? null,
    };
  }

  async getSession(
    code: string,
  ): Promise<StoredPresentationSession | undefined> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .innerJoin(presentations, eq(presentations.sessionId, sessions.id))
      .where(this.condition(code));
    return row ? this.record(row) : undefined;
  }

  async mutateSession(
    code: string,
    update: (record: StoredPresentationSession) => void,
  ): Promise<StoredPresentationSession> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .select()
        .from(sessions)
        .innerJoin(presentations, eq(presentations.sessionId, sessions.id))
        .where(this.condition(code))
        .for("update");
      const record = row ? this.record(row) : undefined;
      if (!record) throw new PresentationNotFoundError("Session not found");
      const deckBefore = JSON.stringify(record.deck);
      update(record);
      record.session.version++;
      const deckChanged = JSON.stringify(record.deck) !== deckBefore;
      await transaction
        .update(presentations)
        .set(deckChanged ? this.values(record) : this.mutationValues(record))
        .where(eq(presentations.sessionId, record.session.id));
      await transaction
        .update(sessions)
        .set({
          version: record.session.version,
          status: record.session.status,
          updatedAt: new Date(),
        })
        .where(eq(sessions.id, record.session.id));
      return record;
    });
  }
}
