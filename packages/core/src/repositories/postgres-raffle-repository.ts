import { randomBytes, randomInt } from "node:crypto";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type {
  Session,
  RaffleCreateInput,
  RafflePublicSnapshot,
  RaffleHistoryRound,
} from "@meetstack/contracts";
import { z } from "zod";
import { StorageAssetUrlSchema } from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import { isPgUniqueViolation } from "../db/pg-errors.js";
import {
  RaffleConflictError,
  RaffleCodeCollisionError,
  type RafflePersistence,
} from "../raffle-persistence.js";
import { SessionCodeConflictError } from "../errors.js";
import { PostgresSessionRepository } from "./postgres-session-repository.js";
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
  prizeImageUrl: StorageAssetUrlSchema.optional(),
  maxWinnersPerDraw: z.number().int().positive().max(1000).default(1),
  allowRepeatWinners: z.boolean().default(false),
  hostTokenHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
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

export class PostgresRaffleRepository implements RafflePersistence {
  constructor(
    private readonly db: Database,
    private readonly select: WinnerSelector = selectWinners,
  ) {}

  async registerSession(input: z.input<typeof registerSchema>) {
    return this.insertSession(this.db, input);
  }
  private async insertSession(
    executor: Pick<Database, "insert">,
    input: z.input<typeof registerSchema>,
  ) {
    const values = registerSchema.parse(input);
    const [row] = await executor
      .insert(raffleSessions)
      .values({ ...values, state: "registering" })
      .returning();
    return row!;
  }
  async createSession(
    session: Session,
    input: RaffleCreateInput & { hostTokenHash: string },
  ): Promise<void> {
    try {
      await this.db.transaction(async (transaction) => {
        await new PostgresSessionRepository(transaction).save(session);
        await this.insertSession(transaction, {
          ...input,
          sessionId: session.id,
        });
      });
    } catch (error) {
      if (
        error instanceof SessionCodeConflictError ||
        isPgUniqueViolation(error, "sessions_code_unique")
      ) {
        throw new RaffleCodeCollisionError("Session code already exists");
      }
      throw error;
    }
  }
  async getHostTokenHash(sessionId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ hash: raffleSessions.hostTokenHash })
      .from(raffleSessions)
      .where(eq(raffleSessions.sessionId, sessionId))
      .limit(1);
    return row?.hash ?? null;
  }
  async getSnapshot(code: string): Promise<RafflePublicSnapshot | undefined> {
    return this.db.transaction(
      async (transaction) => {
        const [row] = await transaction
          .select({ raffle: raffleSessions, code: sessions.code })
          .from(raffleSessions)
          .innerJoin(sessions, eq(sessions.id, raffleSessions.sessionId))
          .where(
            and(
              eq(sessions.code, code.trim().toUpperCase()),
              eq(sessions.toolId, "live-raffle"),
              or(
                isNull(sessions.expiresAt),
                sql`${sessions.expiresAt} > now()`,
              ),
            ),
          )
          .limit(1);
        if (!row) return undefined;
        const [last] = await transaction
          .select({
            roundNumber: drawHistory.roundNumber,
            drawnAt: drawHistory.drawnAt,
            revealAt: drawHistory.revealAt,
            revealedAt: drawHistory.revealedAt,
          })
          .from(drawHistory)
          .where(eq(drawHistory.raffleSessionId, row.raffle.id))
          .orderBy(desc(drawHistory.roundNumber))
          .limit(1);
        return {
          id: row.raffle.sessionId,
          code: row.code,
          title: row.raffle.title,
          prizeImageUrl: row.raffle.prizeImageUrl ?? undefined,
          state: row.raffle.state,
          totalParticipants: row.raffle.totalParticipants,
          currentRound: last?.roundNumber ?? 0,
          allowRepeatWinners: row.raffle.allowRepeatWinners,
          registrationsOpen: row.raffle.registrationsOpen,
          maxWinnersPerDraw: row.raffle.maxWinnersPerDraw,
          pendingDraw:
            last && !last.revealedAt
              ? {
                  roundNumber: last.roundNumber,
                  drawnAt: last.drawnAt.toISOString(),
                  revealAt: last.revealAt.toISOString(),
                }
              : null,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
  async setRegistration(sessionId: string, open: boolean): Promise<void> {
    await this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      if (raffle.state === "drawing" || raffle.state === "completed")
        throw new RaffleConflictError(
          "Registration cannot change in this state",
        );
      await transaction
        .update(raffleSessions)
        .set({
          registrationsOpen: open,
          state: open
            ? "registering"
            : raffle.state === "registering"
              ? "idle"
              : raffle.state,
          updatedAt: new Date(),
        })
        .where(eq(raffleSessions.id, raffle.id));
      await transaction.insert(auditLogs).values({
        sessionId,
        action: open ? "raffle.registration.open" : "raffle.registration.close",
        actorRole: "host",
      });
    });
  }
  async registerParticipant(
    sessionId: string,
    input: { name: string; phoneHash?: string },
  ) {
    const values = participantSchema.parse(input);
    return this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      const matches = await transaction
        .select({ id: participants.id, name: participants.name })
        .from(participants)
        .where(
          and(
            eq(participants.raffleSessionId, raffle.id),
            or(
              sql`lower(btrim(${participants.name})) = lower(${values.name})`,
              values.phoneHash
                ? eq(participants.phoneHash, values.phoneHash)
                : undefined,
            ),
          ),
        );
      if (matches.length > 1)
        throw new RaffleConflictError(
          "Name and phone identify different participants",
        );
      if (matches[0])
        return {
          ...matches[0],
          created: false,
          totalParticipants: raffle.totalParticipants,
        };
      if (!raffle.registrationsOpen || raffle.state !== "registering")
        throw new RaffleConflictError("Registration is closed");
      const [participant] = await transaction
        .insert(participants)
        .values({ ...values, raffleSessionId: raffle.id })
        .returning({ id: participants.id, name: participants.name });
      await transaction
        .update(raffleSessions)
        .set({
          totalParticipants: sql`${raffleSessions.totalParticipants} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(raffleSessions.id, raffle.id));
      return {
        ...participant!,
        created: true,
        totalParticipants: raffle.totalParticipants + 1,
      };
    });
  }
  async hasParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: participants.id })
      .from(participants)
      .innerJoin(
        raffleSessions,
        eq(participants.raffleSessionId, raffleSessions.id),
      )
      .where(
        and(
          eq(raffleSessions.sessionId, sessionId),
          eq(participants.id, participantId),
        ),
      )
      .limit(1);
    return !!row;
  }
  async getRevealedHistory(sessionId: string): Promise<RaffleHistoryRound[]> {
    const rows = await this.db
      .select({ draw: drawHistory })
      .from(drawHistory)
      .innerJoin(
        raffleSessions,
        eq(drawHistory.raffleSessionId, raffleSessions.id),
      )
      .where(
        and(
          eq(raffleSessions.sessionId, sessionId),
          isNotNull(drawHistory.revealedAt),
          lte(drawHistory.revealAt, sql`clock_timestamp()`),
        ),
      )
      .orderBy(asc(drawHistory.roundNumber));
    const ids = [
      ...new Set(rows.flatMap(({ draw }) => draw.winnerParticipantIds)),
    ];
    if (!ids.length) return [];
    const winners = await this.db
      .select({ id: participants.id, name: participants.name })
      .from(participants)
      .where(inArray(participants.id, ids));
    const byId = new Map(winners.map((winner) => [winner.id, winner]));
    return rows.map(({ draw }) => ({
      roundNumber: draw.roundNumber,
      drawnAt: draw.drawnAt.toISOString(),
      revealAt: draw.revealAt.toISOString(),
      revealedAt: draw.revealedAt!.toISOString(),
      winners: draw.winnerParticipantIds
        .map((id) => byId.get(id)!)
        .filter(Boolean),
    }));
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
    if (!raffle) throw new RaffleConflictError("Raffle session not found");
    return raffle;
  }

  async addParticipant(
    sessionId: string,
    input: z.input<typeof participantSchema>,
  ) {
    const values = participantSchema.parse(input);
    return this.db.transaction(async (transaction) => {
      const raffle = await this.lock(transaction, sessionId);
      if (raffle.state !== "registering" || !raffle.registrationsOpen)
        throw new RaffleConflictError("Registration is closed");
      let participant: typeof participants.$inferSelect | undefined;
      try {
        [participant] = await transaction
          .insert(participants)
          .values({ ...values, raffleSessionId: raffle.id })
          .returning();
      } catch (err) {
        if (
          isPgUniqueViolation(err, [
            "participants_raffle_name_unique",
            "participants_raffle_phone_unique",
          ])
        ) {
          throw new RaffleConflictError("Participant already registered");
        }
        throw err;
      }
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
      if (
        raffle.state !== "registering" &&
        raffle.state !== "revealed" &&
        raffle.state !== "idle"
      )
        throw new RaffleConflictError("A draw cannot start in this state");
      const [last] = await transaction
        .select({
          round: sql<number>`coalesce(max(${drawHistory.roundNumber}), 0)::int`,
        })
        .from(drawHistory)
        .where(eq(drawHistory.raffleSessionId, raffle.id));
      if (options.roundNumber !== (last?.round ?? 0) + 1)
        throw new RaffleConflictError("Round already drawn or out of sequence");
      if (options.count > raffle.maxWinnersPerDraw)
        throw new RaffleConflictError("Winner limit exceeded");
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
        throw new RaffleConflictError("Not enough eligible participants");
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
        .set({ state: "drawing", registrationsOpen: false, updatedAt: now })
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
      if (!draw) throw new RaffleConflictError("Draw not found");
      const now = await this.databaseTime(transaction);
      if (now < draw.revealAt)
        throw new RaffleConflictError("Draw cannot be revealed yet");
      if (!draw.revealedAt) {
        if (raffle.state !== "drawing")
          throw new RaffleConflictError("Raffle is not awaiting reveal");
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
