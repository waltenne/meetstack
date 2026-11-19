import { randomBytes, randomInt } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client.js";
import {
  auditLogs,
  drawHistory,
  participants,
  raffleSessions,
  sessions,
} from "../db/schema.js";

const registerSchema = z.object({
  sessionId: z.string().uuid(),
  title: z.string().trim().min(2).max(100),
  maxWinnersPerDraw: z.number().int().positive().max(1000).default(1),
  allowRepeatWinners: z.boolean().default(false),
});
const participantSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phoneHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .transform((value) => value.toLowerCase())
    .optional(),
});
const drawSchema = z.object({
  roundNumber: z.number().int().positive(),
  count: z.number().int().positive().max(1000),
  revealDelayMs: z.number().int().nonnegative().max(86400000).default(5000),
});
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type RaffleParticipant = typeof participants.$inferSelect;
export type WinnerSelector = (
  eligible: readonly RaffleParticipant[],
  count: number,
) => readonly string[];

function selectWinners(
  eligible: readonly RaffleParticipant[],
  count: number,
): string[] {
  const pool = [...eligible];
  const winners: string[] = [];
  while (winners.length < count) {
    const [winner] = pool.splice(randomInt(pool.length), 1);
    winners.push(winner!.id);
  }
  return winners;
}

export class PostgresRaffleRepository {
  constructor(
    private readonly db: Database,
    private readonly select: WinnerSelector = selectWinners,
  ) {}

  async registerSession(input: z.input<typeof registerSchema>) {
    const values = registerSchema.parse(input);
    const [row] = await this.db
      .insert(raffleSessions)
      .values({ ...values, state: "registering" })
      .returning();
    return row!;
  }

  async findBySessionId(sessionId: string) {
    const [row] = await this.db
      .select()
      .from(raffleSessions)
      .where(eq(raffleSessions.sessionId, sessionId))
      .limit(1);
    return row;
  }

  async findByPublicCode(code: string) {
    const [row] = await this.db
      .select({ raffle: raffleSessions })
      .from(raffleSessions)
      .innerJoin(sessions, eq(raffleSessions.sessionId, sessions.id))
      .where(eq(sessions.code, code.trim().toUpperCase()))
      .limit(1);
    return row?.raffle;
  }

  private async lock(transaction: Transaction, sessionId: string) {
    z.string().uuid().parse(sessionId);
    const [raffle] = await transaction
      .select()
      .from(raffleSessions)
      .where(eq(raffleSessions.sessionId, sessionId))
      .for("update");
    if (!raffle) throw new Error("Raffle session not found");
    return raffle;
  }

  async addParticipant(
    sessionId: string,
    input: z.input<typeof participantSchema>,
  ) {
    const values = participantSchema.parse(input);
    return this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      if (raffle.state !== "registering")
        throw new Error("Registration is closed");
      const [participant] = await transaction
        .insert(participants)
        .values({ ...values, raffleSessionId: raffle.id })
        .returning();
      await transaction
        .update(raffleSessions)
        .set({
          totalParticipants: sql`${raffleSessions.totalParticipants} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(raffleSessions.id, raffle.id));
      return participant!;
    });
  }

  async executeDraw(sessionId: string, input: z.input<typeof drawSchema>) {
    const options = drawSchema.parse(input);
    return this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      if (raffle.state !== "registering" && raffle.state !== "revealed")
        throw new Error("A draw cannot start in this state");
      const [last] = await transaction
        .select({
          round: sql<number>`coalesce(max(${drawHistory.roundNumber}), 0)::int`,
        })
        .from(drawHistory)
        .where(eq(drawHistory.raffleSessionId, raffle.id));
      if (options.roundNumber !== (last?.round ?? 0) + 1)
        throw new Error("Round already drawn or out of sequence");
      if (options.count > raffle.maxWinnersPerDraw)
        throw new Error("Winner limit exceeded");
      const eligible = await transaction
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.raffleSessionId, raffle.id),
            eq(participants.status, "active"),
            raffle.allowRepeatWinners
              ? undefined
              : eq(participants.isWinner, false),
          ),
        )
        .orderBy(asc(participants.id));
      if (eligible.length < options.count)
        throw new Error("Not enough eligible participants");
      const winnerIds = [...this.select(eligible, options.count)];
      const eligibleIds = new Set(
        eligible.map((participant) => participant.id),
      );
      if (
        winnerIds.length !== options.count ||
        new Set(winnerIds).size !== options.count ||
        winnerIds.some((id) => !eligibleIds.has(id))
      ) {
        throw new Error("Invalid winner selection");
      }
      const now = await this.databaseTime(transaction);
      const revealAt = new Date(now.getTime() + options.revealDelayMs);
      const [draw] = await transaction
        .insert(drawHistory)
        .values({
          raffleSessionId: raffle.id,
          roundNumber: options.roundNumber,
          winnerParticipantIds: winnerIds,
          drawnAt: now,
          revealAt,
          randomnessSeed: randomBytes(32).toString("hex"),
        })
        .returning({
          id: drawHistory.id,
          roundNumber: drawHistory.roundNumber,
          drawnAt: drawHistory.drawnAt,
          revealAt: drawHistory.revealAt,
        });
      await transaction
        .update(participants)
        .set({ isWinner: true })
        .where(inArray(participants.id, winnerIds));
      await transaction
        .update(raffleSessions)
        .set({ state: "drawing", updatedAt: now })
        .where(eq(raffleSessions.id, raffle.id));
      await transaction.insert(auditLogs).values({
        sessionId,
        action: "raffle.draw",
        actorRole: "host",
        payload: { drawId: draw!.id, roundNumber: options.roundNumber },
      });
      return draw!;
    });
  }

  async revealDraw(sessionId: string, roundNumber: number) {
    z.number().int().positive().parse(roundNumber);
    return this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      const [draw] = await transaction
        .select()
        .from(drawHistory)
        .where(
          and(
            eq(drawHistory.raffleSessionId, raffle.id),
            eq(drawHistory.roundNumber, roundNumber),
          ),
        )
        .limit(1);
      if (!draw) throw new Error("Draw not found");
      const now = await this.databaseTime(transaction);
      if (now < draw.revealAt) throw new Error("Draw cannot be revealed yet");
      if (!draw.revealedAt) {
        if (raffle.state !== "drawing")
          throw new Error("Raffle is not awaiting reveal");
        await transaction
          .update(drawHistory)
          .set({ revealedAt: now })
          .where(eq(drawHistory.id, draw.id));
        await transaction
          .update(raffleSessions)
          .set({ state: "revealed", updatedAt: now })
          .where(eq(raffleSessions.id, raffle.id));
        await transaction.insert(auditLogs).values({
          sessionId,
          action: "raffle.reveal",
          actorRole: "host",
          payload: { drawId: draw.id },
        });
      }
      return {
        id: draw.id,
        roundNumber,
        winnerParticipantIds: draw.winnerParticipantIds,
        revealedAt: draw.revealedAt ?? now,
      };
    });
  }

  private async databaseTime(transaction: Transaction): Promise<Date> {
    const result = await transaction.execute<{ now: string }>(
      sql`SELECT clock_timestamp()::text AS now`,
    );
    return new Date(result.rows[0]!.now);
  }
}
