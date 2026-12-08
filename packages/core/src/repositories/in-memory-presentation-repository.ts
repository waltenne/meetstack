import type { SessionStore } from "../session-store.js";
import { InMemorySessionStore } from "../session-store.js";
import {
  PresentationCodeCollisionError,
  PresentationNotFoundError,
  type PresentationPersistence,
  type StoredPresentationDeck,
  type StoredPresentationSession,
} from "../presentation-persistence.js";

export class InMemoryPresentationRepository implements PresentationPersistence {
  private readonly decks = new Map<string, StoredPresentationDeck>();
  private readonly sessions = new Map<string, StoredPresentationSession>();
  private readonly locks = new Map<string, Promise<void>>();

  constructor(
    private readonly sessionStore: SessionStore = new InMemorySessionStore(),
  ) {}

  private async locked<T>(key: string, action: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, current);
    await previous;
    try {
      return await action();
    } finally {
      release();
      if (this.locks.get(key) === current) this.locks.delete(key);
    }
  }

  async createDeck(record: StoredPresentationDeck): Promise<void> {
    await this.locked(`deck:${record.deck.id}`, async () => {
      if (this.decks.has(record.deck.id))
        throw new PresentationCodeCollisionError("Deck already exists");
      this.decks.set(record.deck.id, structuredClone(record));
    });
  }

  async getDeck(id: string): Promise<StoredPresentationDeck | undefined> {
    return structuredClone(this.decks.get(id));
  }

  async updateDeck(
    id: string,
    update: (record: StoredPresentationDeck) => void,
  ): Promise<StoredPresentationDeck> {
    return this.locked(`deck:${id}`, async () => {
      const record = await this.getDeck(id);
      if (!record) throw new PresentationNotFoundError("Deck not found");
      update(record);
      this.decks.set(id, structuredClone(record));
      return record;
    });
  }

  async createSession(record: StoredPresentationSession): Promise<void> {
    await this.locked("create", async () => {
      const code = record.session.publicCode;
      if (
        this.sessions.has(code) ||
        (await this.sessionStore.findByPublicCode(code))
      )
        throw new PresentationCodeCollisionError("Session code already exists");
      if (!this.decks.has(record.deck.id))
        throw new PresentationNotFoundError("Deck not found");
      await this.sessionStore.save(record.session);
      this.sessions.set(code, structuredClone(record));
    });
  }

  async getSession(
    code: string,
  ): Promise<StoredPresentationSession | undefined> {
    const record = this.sessions.get(code);
    const session = await this.sessionStore.findByPublicCode(code);
    if (
      !session ||
      session.toolId !== "live-presentations" ||
      session.id !== record?.session.id
    )
      return undefined;
    if (
      record?.session.expiresAt &&
      Date.parse(record.session.expiresAt) <= Date.now()
    )
      return undefined;
    return structuredClone(record);
  }

  async mutateSession(
    code: string,
    update: (record: StoredPresentationSession) => void,
  ): Promise<StoredPresentationSession> {
    return this.locked(`session:${code}`, async () => {
      const record = await this.getSession(code);
      if (!record) throw new PresentationNotFoundError("Session not found");
      update(record);
      record.session.version++;
      await this.sessionStore.save(record.session);
      this.sessions.set(code, structuredClone(record));
      return record;
    });
  }
}
