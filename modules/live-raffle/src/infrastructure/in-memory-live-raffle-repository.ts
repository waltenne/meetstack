import { randomUUID } from "node:crypto";
import {
  RaffleCreateSchema,
  type RaffleCreateInput,
  type RaffleHistoryRound,
  type RafflePublicSnapshot,
  type Session,
} from "@meetstack/contracts";
import { InMemorySessionStore, type SessionStore } from "@meetstack/core";
import {
  RaffleConflictError,
  RaffleCodeCollisionError,
  type RafflePersistence,
} from "@meetstack/core/server";
import { DrawEngine } from "../domain/draw-engine.js";
import type { Participant } from "../domain/participant.js";

interface StoredParticipant extends Participant {
  phoneHash?: string;
}
interface StoredDraw {
  id: string;
  roundNumber: number;
  drawnAt: Date;
  revealAt: Date;
  revealedAt: Date | null;
  winnerParticipantIds: string[];
}
interface StoredRaffle {
  snapshot: RafflePublicSnapshot;
  hostTokenHash: string;
  participants: StoredParticipant[];
  draws: StoredDraw[];
}

export class InMemoryLiveRaffleRepository implements RafflePersistence {
  private readonly records = new Map<string, StoredRaffle>();
  private readonly codes = new Map<string, string>();
  private readonly locks = new Map<string, Promise<void>>();
  private readonly engine = new DrawEngine();

  constructor(
    private readonly sessions: SessionStore = new InMemorySessionStore(),
    private readonly now: () => number = Date.now,
  ) {}

  private async locked<T>(
    key: string,
    operation: () => Promise<T> | T,
  ): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, current);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this.locks.get(key) === current) this.locks.delete(key);
    }
  }

  private async transaction<T>(
    id: string,
    operation: (record: StoredRaffle) => T,
  ): Promise<T> {
    return this.locked(id, () => {
      const existing = this.records.get(id);
      if (!existing) throw new RaffleConflictError("Raffle session not found");
      const record = structuredClone(existing);
      const result = operation(record);
      this.records.set(id, record);
      return structuredClone(result);
    });
  }

  async createSession(
    session: Session,
    input: RaffleCreateInput & { hostTokenHash: string },
  ): Promise<void> {
    const options = RaffleCreateSchema.parse({
      title: input.title,
      prizeImageUrl: input.prizeImageUrl,
      maxWinnersPerDraw: input.maxWinnersPerDraw,
      allowRepeatWinners: input.allowRepeatWinners,
    });
    await this.locked("create", async () => {
      if (await this.sessions.findByPublicCode(session.publicCode))
        throw new RaffleCodeCollisionError("Session code already exists");
      await this.sessions.save(session);
      this.records.set(session.id, {
        hostTokenHash: input.hostTokenHash,
        participants: [],
        draws: [],
        snapshot: {
          id: session.id,
          code: session.publicCode,
          title: options.title,
          prizeImageUrl: options.prizeImageUrl,
          state: "registering",
          registrationsOpen: true,
          totalParticipants: 0,
          currentRound: 0,
          maxWinnersPerDraw: options.maxWinnersPerDraw,
          allowRepeatWinners: options.allowRepeatWinners,
          pendingDraw: null,
        },
      });
      this.codes.set(session.publicCode, session.id);
    });
  }

  async getSnapshot(code: string): Promise<RafflePublicSnapshot | undefined> {
    const id = this.codes.get(code.trim().toUpperCase());
    if (!id) return undefined;
    const session = await this.sessions.findById(id);
    if (!session || session.toolId !== "live-raffle") return undefined;
    return structuredClone(this.records.get(id)?.snapshot);
  }

  async getHostTokenHash(id: string): Promise<string | null> {
    return this.records.get(id)?.hostTokenHash ?? null;
  }

  async registerParticipant(
    id: string,
    input: { name: string; phoneHash?: string },
  ) {
    return this.transaction(id, (record) => {
      const matches = record.participants.filter(
        (participant) =>
          participant.name.toLowerCase() === input.name.toLowerCase() ||
          (input.phoneHash && participant.phoneHash === input.phoneHash),
      );
      if (matches.length > 1)
        throw new RaffleConflictError(
          "Name and phone identify different participants",
        );
      const existing = matches[0];
      if (existing)
        return {
          id: existing.id,
          name: existing.name,
          created: false,
          totalParticipants: record.participants.length,
        };
      if (
        !record.snapshot.registrationsOpen ||
        record.snapshot.state !== "registering"
      )
        throw new RaffleConflictError("Registration is closed");
      const participant: StoredParticipant = {
        id: randomUUID(),
        name: input.name,
        phoneHash: input.phoneHash,
        joinedAt: new Date(this.now()).toISOString(),
        hasWon: false,
      };
      record.participants.push(participant);
      record.snapshot.totalParticipants = record.participants.length;
      return {
        id: participant.id,
        name: participant.name,
        created: true,
        totalParticipants: record.participants.length,
      };
    });
  }

  async setRegistration(id: string, open: boolean): Promise<void> {
    await this.transaction(id, (record) => {
      if (
        record.snapshot.state === "drawing" ||
        record.snapshot.state === "completed"
      )
        throw new RaffleConflictError(
          "Registration cannot change in this state",
        );
      record.snapshot.registrationsOpen = open;
      record.snapshot.state = open
        ? "registering"
        : record.snapshot.state === "registering"
          ? "idle"
          : record.snapshot.state;
    });
  }

  async executeDraw(
    id: string,
    options: { roundNumber: number; count: number; revealDelayMs?: number },
  ) {
    return this.transaction(id, (record) => {
      if (!["idle", "registering", "revealed"].includes(record.snapshot.state))
        throw new RaffleConflictError("A draw cannot start in this state");
      if (options.roundNumber !== record.snapshot.currentRound + 1)
        throw new RaffleConflictError("Round already drawn or out of sequence");
      if (
        options.count < 1 ||
        options.count > record.snapshot.maxWinnersPerDraw
      )
        throw new RaffleConflictError("Winner limit exceeded");
      const eligible = record.participants.filter(
        (participant) =>
          record.snapshot.allowRepeatWinners || !participant.hasWon,
      );
      if (eligible.length < options.count)
        throw new RaffleConflictError("Not enough eligible participants");
      const winners = this.engine.draw(
        eligible,
        options.count,
        !record.snapshot.allowRepeatWinners,
      ).winners;
      const winnerIds = winners.map((winner) => winner.id);
      const draw = {
        id: randomUUID(),
        roundNumber: options.roundNumber,
        drawnAt: new Date(this.now()),
        revealAt: new Date(this.now() + (options.revealDelayMs ?? 5000)),
      };
      record.draws.push({
        ...draw,
        winnerParticipantIds: winnerIds,
        revealedAt: null,
      });
      for (const participant of record.participants)
        if (winnerIds.includes(participant.id)) participant.hasWon = true;
      Object.assign(record.snapshot, {
        state: "drawing",
        registrationsOpen: false,
        currentRound: options.roundNumber,
        pendingDraw: {
          roundNumber: draw.roundNumber,
          drawnAt: draw.drawnAt.toISOString(),
          revealAt: draw.revealAt.toISOString(),
        },
      });
      return draw;
    });
  }

  async revealDraw(id: string, roundNumber: number) {
    return this.transaction(id, (record) => {
      const draw = record.draws.find(
        (entry) => entry.roundNumber === roundNumber,
      );
      if (!draw) throw new RaffleConflictError("Draw not found");
      if (this.now() < draw.revealAt.getTime())
        throw new RaffleConflictError("Draw cannot be revealed yet");
      if (!draw.revealedAt) {
        if (record.snapshot.state !== "drawing")
          throw new RaffleConflictError("Raffle is not awaiting reveal");
        draw.revealedAt = new Date(this.now());
        record.snapshot.state = "revealed";
        record.snapshot.pendingDraw = null;
      }
      return {
        id: draw.id,
        roundNumber,
        winnerParticipantIds: draw.winnerParticipantIds,
        revealedAt: draw.revealedAt,
      };
    });
  }

  async getRevealedHistory(id: string): Promise<RaffleHistoryRound[]> {
    const record = this.records.get(id);
    if (!record) return [];
    return record.draws
      .filter(
        (draw) => draw.revealedAt && draw.revealAt.getTime() <= this.now(),
      )
      .map((draw) => ({
        roundNumber: draw.roundNumber,
        drawnAt: draw.drawnAt.toISOString(),
        revealAt: draw.revealAt.toISOString(),
        revealedAt: draw.revealedAt!.toISOString(),
        winners: draw.winnerParticipantIds.map((winnerId) => {
          const participant = record.participants.find(
            (entry) => entry.id === winnerId,
          )!;
          return { id: participant.id, name: participant.name };
        }),
      }));
  }

  async hasParticipant(id: string, participantId: string): Promise<boolean> {
    return (
      this.records
        .get(id)
        ?.participants.some(
          (participant) => participant.id === participantId,
        ) ?? false
    );
  }
}
