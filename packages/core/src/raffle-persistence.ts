import type {
  Session,
  RaffleCreateInput,
  RafflePublicSnapshot,
  RaffleHistoryRound,
} from "@meetstack/contracts";

export interface RafflePersistence {
  createSession(
    session: Session,
    input: RaffleCreateInput & { hostTokenHash: string },
  ): Promise<void>;
  getSnapshot(code: string): Promise<RafflePublicSnapshot | undefined>;
  getHostTokenHash(sessionId: string): Promise<string | null>;
  registerParticipant(
    sessionId: string,
    input: { name: string; phoneHash?: string },
  ): Promise<{
    id: string;
    name: string;
    created: boolean;
    totalParticipants: number;
  }>;
  setRegistration(sessionId: string, open: boolean): Promise<void>;
  executeDraw(
    sessionId: string,
    input: { roundNumber: number; count: number; revealDelayMs?: number },
  ): Promise<{
    id: string;
    roundNumber: number;
    drawnAt: Date;
    revealAt: Date;
  }>;
  revealDraw(
    sessionId: string,
    roundNumber: number,
  ): Promise<{
    id: string;
    roundNumber: number;
    winnerParticipantIds: string[];
    revealedAt: Date;
  }>;
  getRevealedHistory(sessionId: string): Promise<RaffleHistoryRound[]>;
  hasParticipant(sessionId: string, participantId: string): Promise<boolean>;
}

export class RaffleConflictError extends Error {}
export class RaffleCodeCollisionError extends RaffleConflictError {}
