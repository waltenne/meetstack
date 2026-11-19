import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { and, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase, checkDbHealth } from "../src/db/client.js";
import {
  sessions,
  raffleSessions,
  participants,
  drawHistory,
  presentations,
  auditLogs,
} from "../src/db/schema.js";
import { PostgresSessionRepository } from "../src/repositories/postgres-session-repository.js";
import { PostgresRaffleRepository } from "../src/repositories/postgres-raffle-repository.js";
import { RaffleCodeCollisionError } from "../src/raffle-persistence.js";
import type { Session } from "@meetstack/contracts";

describe("Database schema and health", () => {
  it("defines all six tables and uniqueness guards", () => {
    expect(
      [
        sessions,
        presentations,
        raffleSessions,
        participants,
        drawHistory,
        auditLogs,
      ].map((table) => getTableConfig(table).name),
    ).toEqual([
      "sessions",
      "presentations",
      "raffle_sessions",
      "participants",
      "draw_history",
      "audit_logs",
    ]);
    expect(
      getTableConfig(drawHistory).indexes.some((entry) => entry.config.unique),
    ).toBe(true);
    expect(
      getTableConfig(participants).indexes.filter(
        (entry) => entry.config.unique,
      ),
    ).toHaveLength(2);
    expect(
      getTableConfig(sessions).columns.find((column) => column.name === "code")
        ?.isUnique,
    ).toBe(true);
  });

  it("reports database health without exposing connection errors", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    expect(
      await checkDbHealth({ query } as Parameters<typeof checkDbHealth>[0]),
    ).toBe(true);
    query.mockRejectedValue(new Error("connection unavailable"));
    expect(
      await checkDbHealth({ query } as Parameters<typeof checkDbHealth>[0]),
    ).toBe(false);
  });
});

const connectionString = process.env.MEETSTACK_TEST_DATABASE_URL;
describe.skipIf(!connectionString)("PostgreSQL repositories", () => {
  const database = createDatabase({ connectionString, max: 10 });
  const sessionRepo = new PostgresSessionRepository(database.db);
  const raffleRepo = new PostgresRaffleRepository(database.db);
  const createdIds: string[] = [];

  beforeAll(async () => {
    await migrate(database.db, {
      migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
    });
  });
  afterAll(async () => {
    for (const id of createdIds) await sessionRepo.delete(id);
    await database.close();
  });

  async function session(overrides: Partial<Session> = {}) {
    const id = randomUUID();
    const value: Session = {
      id,
      publicCode: id.replaceAll("-", "").slice(0, 6).toUpperCase(),
      toolId: "live-raffle",
      status: "pending",
      version: 1,
      createdAt: new Date().toISOString(),
      metadata: { title: "Teste", nested: { value: true } },
      ...overrides,
    };
    createdIds.push(value.id);
    await sessionRepo.save(value);
    return value;
  }

  async function raffle(
    count = 3,
    options: { maxWinnersPerDraw?: number; allowRepeatWinners?: boolean } = {},
  ) {
    const parent = await session();
    await raffleRepo.registerSession({
      sessionId: parent.id,
      title: "Teste",
      ...options,
    });
    for (let index = 0; index < count; index++)
      await raffleRepo.addParticipant(parent.id, {
        name: `Participant ${index}`,
      });
    return parent;
  }

  it("round-trips SessionStore fields, updates and deletes", async () => {
    const initial = await session();
    expect(await sessionRepo.findById(initial.id)).toEqual(initial);
    expect(
      await sessionRepo.findByPublicCode(
        ` ${initial.publicCode.toLowerCase()} `,
      ),
    ).toEqual(initial);
    const updated = { ...initial, version: 2, status: "active" as const };
    await sessionRepo.save(updated);
    expect(await sessionRepo.findById(initial.id)).toEqual(updated);
    expect(await sessionRepo.listActive("live-raffle")).toContainEqual(updated);
    expect(await sessionRepo.listActive("nonexistent")).toEqual([]);
    expect(await sessionRepo.delete(initial.id)).toBe(true);
    expect(await sessionRepo.delete(initial.id)).toBe(false);
  });

  it("excludes expired sessions and rejects duplicate public codes", async () => {
    const expired = await session({
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    expect(await sessionRepo.findById(expired.id)).toBeUndefined();
    expect(
      await sessionRepo.findByPublicCode(expired.publicCode),
    ).toBeUndefined();
    expect(await sessionRepo.listActive()).not.toContainEqual(expired);
    const existing = await session();
    await expect(
      session({ publicCode: existing.publicCode }),
    ).rejects.toThrow();
  });

  it("enforces foreign keys and database checks", async () => {
    await expect(
      raffleRepo.registerSession({ sessionId: randomUUID(), title: "Missing" }),
    ).rejects.toThrow();
    const parent = await session();
    await expect(
      database.db
        .insert(presentations)
        .values({ sessionId: parent.id, reactionsCount: -1 }),
    ).rejects.toThrow();
  });

  it("rolls back parent session creation if raffle initialization fails", async () => {
    const id = randomUUID();
    await expect(
      raffleRepo.createSession(
        {
          id,
          publicCode: "RBCK01",
          toolId: "live-raffle",
          status: "active",
          createdAt: new Date().toISOString(),
          version: 1,
        },
        {
          title: "Invalid",
          maxWinnersPerDraw: 0,
          hostTokenHash: "a".repeat(64),
        },
      ),
    ).rejects.toThrow();
    expect(await sessionRepo.findById(id)).toBeUndefined();
  });

  it("identifies public code collisions without overwriting existing sessions", async () => {
    const existing = await session();
    await expect(
      raffleRepo.createSession(
        { ...existing, id: randomUUID() },
        { title: "Duplicate code", hostTokenHash: "a".repeat(64) },
      ),
    ).rejects.toBeInstanceOf(RaffleCodeCollisionError);
    expect(await sessionRepo.findById(existing.id)).toEqual(existing);
  });

  it("registers atomically, normalizes duplicates and rolls back counters", async () => {
    const parent = await raffle(0);
    const results = await Promise.allSettled([
      raffleRepo.addParticipant(parent.id, {
        name: "Alice",
        phoneHash: "a".repeat(64),
      }),
      raffleRepo.addParticipant(parent.id, {
        name: " alice ",
        phoneHash: "b".repeat(64),
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      (await raffleRepo.findBySessionId(parent.id))?.totalParticipants,
    ).toBe(1);
    const [registered] = await database.db
      .select()
      .from(participants)
      .where(
        eq(
          participants.raffleSessionId,
          (await raffleRepo.findBySessionId(parent.id))!.id,
        ),
      );
    await expect(
      raffleRepo.addParticipant(parent.id, {
        name: "Other",
        phoneHash: registered!.phoneHash!,
      }),
    ).rejects.toThrow();
    expect(
      (await raffleRepo.findByPublicCode(parent.publicCode))?.totalParticipants,
    ).toBe(1);
  });

  it("allows only one concurrent draw per round and hides winners until reveal", async () => {
    const parent = await raffle();
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        raffleRepo.executeDraw(parent.id, {
          roundNumber: 1,
          count: 1,
          revealDelayMs: 0,
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const success = results.find((result) => result.status === "fulfilled");
    expect(success?.status === "fulfilled" && success.value).not.toHaveProperty(
      "winnerParticipantIds",
    );
    const revealed = await raffleRepo.revealDraw(parent.id, 1);
    expect(revealed.winnerParticipantIds).toHaveLength(1);
    expect(await raffleRepo.revealDraw(parent.id, 1)).toEqual(revealed);
    await expect(
      raffleRepo.executeDraw(parent.id, { roundNumber: 1, count: 1 }),
    ).rejects.toThrow("Round");
    await raffleRepo.executeDraw(parent.id, {
      roundNumber: 2,
      count: 1,
      revealDelayMs: 0,
    });
    const next = await raffleRepo.revealDraw(parent.id, 2);
    expect(next.winnerParticipantIds[0]).not.toBe(
      revealed.winnerParticipantIds[0],
    );
  });

  it("rejects premature reveal and enrollment while drawing", async () => {
    const parent = await raffle();
    const draw = await raffleRepo.executeDraw(parent.id, {
      roundNumber: 1,
      count: 1,
      revealDelayMs: 60000,
    });
    await expect(raffleRepo.revealDraw(parent.id, 1)).rejects.toThrow("yet");
    await expect(
      raffleRepo.addParticipant(parent.id, { name: "Too late" }),
    ).rejects.toThrow("closed");
    const [pending] = await database.db
      .select()
      .from(drawHistory)
      .where(eq(drawHistory.id, draw.id));
    expect(pending?.revealedAt).toBeNull();
    expect((await raffleRepo.findBySessionId(parent.id))?.state).toBe(
      "drawing",
    );
  });

  it("rolls back invalid selections, enforces winner limits and excludes disqualified participants", async () => {
    const parent = await raffle(2, { maxWinnersPerDraw: 2 });
    const invalid = new PostgresRaffleRepository(database.db, (eligible) => [
      eligible[0]!.id,
      eligible[0]!.id,
    ]);
    await expect(
      invalid.executeDraw(parent.id, { roundNumber: 1, count: 2 }),
    ).rejects.toThrow("Invalid winner");
    expect((await raffleRepo.findBySessionId(parent.id))?.state).toBe(
      "registering",
    );
    await expect(
      raffleRepo.executeDraw(parent.id, { roundNumber: 1, count: 3 }),
    ).rejects.toThrow("limit");
    const raffleId = (await raffleRepo.findBySessionId(parent.id))!.id;
    await database.db
      .update(participants)
      .set({ status: "disqualified" })
      .where(eq(participants.raffleSessionId, raffleId));
    await expect(
      raffleRepo.executeDraw(parent.id, { roundNumber: 1, count: 1 }),
    ).rejects.toThrow("eligible");
    expect(
      await database.db
        .select()
        .from(drawHistory)
        .where(eq(drawHistory.raffleSessionId, raffleId)),
    ).toEqual([]);
  });

  it("allows configured repeat winners and audits draw/reveal once", async () => {
    const parent = await raffle(1, { allowRepeatWinners: true });
    await raffleRepo.executeDraw(parent.id, {
      roundNumber: 1,
      count: 1,
      revealDelayMs: 0,
    });
    const first = await raffleRepo.revealDraw(parent.id, 1);
    await raffleRepo.revealDraw(parent.id, 1);
    await raffleRepo.executeDraw(parent.id, {
      roundNumber: 2,
      count: 1,
      revealDelayMs: 0,
    });
    const second = await raffleRepo.revealDraw(parent.id, 2);
    expect(first.winnerParticipantIds).toEqual(second.winnerParticipantIds);
    const logs = await database.db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.sessionId, parent.id),
          eq(auditLogs.action, "raffle.reveal"),
        ),
      );
    expect(logs).toHaveLength(2);
    expect(await database.checkDbHealth()).toBe(true);
    await expect(database.db.execute(sql`SELECT 1`)).resolves.toBeDefined();
  });
});
