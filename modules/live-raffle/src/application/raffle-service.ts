import { randomUUID } from "node:crypto";
import { DrawEngine, DrawResult } from "../domain/draw-engine.js";
import { Participant } from "../domain/participant.js";
import { RaffleSession } from "../domain/raffle-session.js";
import {
  InMemoryRaffleRepository,
  RaffleRepository,
} from "../infrastructure/in-memory-raffle-repo.js";

export class RaffleService {
  constructor(
    private readonly repo: RaffleRepository = new InMemoryRaffleRepository(),
    private readonly engine: DrawEngine = new DrawEngine(),
  ) {}

  public async registerSession(
    sessionId: string,
    publicCode: string,
    title: string = "Sorteio ao Vivo",
  ): Promise<RaffleSession> {
    const session: RaffleSession = {
      sessionId,
      publicCode,
      title,
      participants: [],
      history: [],
      isDrawing: false,
      currentRound: 1,
    };
    await this.repo.save(session);
    return session;
  }

  public async addParticipant(
    sessionId: string,
    name: string,
  ): Promise<Participant> {
    const session = await this.repo.findBySessionId(sessionId);
    if (!session) {
      throw new Error(`Raffle session "${sessionId}" not found`);
    }

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      throw new Error("Participant name must have at least 2 characters");
    }

    // Check duplicate by name (case-insensitive)
    const exists = session.participants.some(
      (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (exists) {
      throw new Error(`Participant "${cleanName}" is already registered`);
    }

    const participant: Participant = {
      id: randomUUID(),
      name: cleanName,
      joinedAt: new Date().toISOString(),
      hasWon: false,
    };

    session.participants.push(participant);
    await this.repo.save(session);
    return participant;
  }

  /**
   * Executes a cryptographically secure draw with deferred reveal and concurrency locking.
   */
  public async executeDraw(
    sessionId: string,
    options: {
      count: number;
      excludePreviousWinners?: boolean;
      revealDelayMs?: number;
    },
  ): Promise<DrawResult> {
    const session = await this.repo.findBySessionId(sessionId);
    if (!session) {
      throw new Error(`Raffle session "${sessionId}" not found`);
    }

    // Concurrency lock: prevent simultaneous draws
    if (session.isDrawing) {
      throw new Error("A draw is already in progress for this session");
    }

    session.isDrawing = true;
    await this.repo.save(session);

    try {
      const result = this.engine.draw(
        session.participants,
        options.count,
        options.excludePreviousWinners ?? true,
        options.revealDelayMs ?? 5000,
        session.currentRound,
      );

      // Mark winners
      const winnerIds = new Set(result.winners.map((w) => w.id));
      session.participants = session.participants.map((p) =>
        winnerIds.has(p.id) ? { ...p, hasWon: true } : p,
      );

      session.history.push(result);
      session.currentRound++;
      session.isDrawing = false;

      await this.repo.save(session);
      return result;
    } catch (error) {
      session.isDrawing = false;
      await this.repo.save(session);
      throw error;
    }
  }

  public async getSession(
    sessionId: string,
  ): Promise<RaffleSession | undefined> {
    return this.repo.findBySessionId(sessionId);
  }

  public async getSessionByCode(
    code: string,
  ): Promise<RaffleSession | undefined> {
    return this.repo.findByPublicCode(code);
  }
}
