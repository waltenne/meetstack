import type {
  PresentationDeck,
  PresentationSessionState,
  Session,
} from "@meetstack/contracts";

export interface StoredPresentationDeck {
  deck: PresentationDeck;
  hostTokenHash: string;
}

export interface StoredPresentationSession {
  session: Session;
  deck: PresentationDeck;
  hostTokenHash: string;
  state: PresentationSessionState;
  timerStartedAt: number | null;
}

export interface PresentationPersistence {
  createDeck(record: StoredPresentationDeck): Promise<void>;
  getDeck(id: string): Promise<StoredPresentationDeck | undefined>;
  updateDeck(
    id: string,
    update: (record: StoredPresentationDeck) => void,
  ): Promise<StoredPresentationDeck>;
  createSession(record: StoredPresentationSession): Promise<void>;
  getSession(code: string): Promise<StoredPresentationSession | undefined>;
  mutateSession(
    code: string,
    update: (record: StoredPresentationSession) => void,
  ): Promise<StoredPresentationSession>;
}

export class PresentationConflictError extends Error {}
export class PresentationNotFoundError extends Error {}
export class PresentationCodeCollisionError extends PresentationConflictError {}
