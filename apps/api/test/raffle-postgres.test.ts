import { createHash } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  createDatabase,
  PostgresRaffleRepository,
  PostgresSessionRepository,
  RedisCache,
} from "@meetstack/core/server";
import { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import { buildServer } from "../src/server.js";

const connectionString = process.env.MEETSTACK_TEST_DATABASE_URL;

describe.skipIf(!connectionString)(
  "PostgreSQL Live Raffle HTTP persistence",
  () => {
    const apps: ReturnType<typeof buildServer>[] = [];
    const createdIds: string[] = [];
    afterAll(async () => {
      for (const app of apps) await app.close();
      const cleanup = createDatabase({ connectionString });
      try {
        for (const id of createdIds)
          await new PostgresSessionRepository(cleanup.db).delete(id);
      } finally {
        await cleanup.close();
      }
    });

    function instance() {
      const database = createDatabase({ connectionString });
      const cache = new RedisCache({
        url: process.env.MEETSTACK_TEST_REDIS_URL,
      });
      const app = buildServer({
        sessionStore: new PostgresSessionRepository(database.db),
        raffleService: new LiveRaffleService(
          new PostgresRaffleRepository(database.db),
          cache,
        ),
        cache,
        dbHealthCheck: database.checkDbHealth,
      });
      app.addHook("onClose", async () => {
        await database.close();
      });
      apps.push(app);
      return { app, database };
    }

    it("persists host authorization and revealed history across API restarts, with concurrent PostgreSQL guards", async () => {
      const first = instance();
      await first.app.listen({ host: "127.0.0.1", port: 0 });
      const created = await first.app.inject({
        method: "POST",
        url: "/api/raffle/sessions",
        payload: { title: "Persistent meetup", maxWinnersPerDraw: 2 },
      });
      expect(created.statusCode).toBe(201);
      const session = created.json<{
        id: string;
        code: string;
        hostToken: string;
      }>();
      createdIds.push(session.id);
      const base = `/api/raffle/${session.code}`;
      const headers = { authorization: `Bearer ${session.hostToken}` };
      const result = await first.database.pool.query(
        "SELECT host_token_hash FROM raffle_sessions WHERE session_id = $1",
        [session.id],
      );
      expect(result.rows[0].host_token_hash).toBe(
        createHash("sha256").update(session.hostToken).digest("hex"),
      );
      const registered = await Promise.all(
        Array.from({ length: 12 }, () =>
          first.app.inject({
            method: "POST",
            url: `${base}/participants`,
            payload: { name: "Alice", phone: "11999991234" },
          }),
        ),
      );
      expect(
        registered.filter((response) => response.statusCode === 201),
      ).toHaveLength(1);
      expect(
        registered.filter((response) => response.statusCode === 200),
      ).toHaveLength(11);
      const alice = registered[0]!.json();
      await first.app.inject({
        method: "POST",
        url: `${base}/participants`,
        payload: { name: "Bob" },
      });
      const draws = await Promise.all(
        Array.from({ length: 4 }, () =>
          first.app.inject({
            method: "POST",
            url: `${base}/draw`,
            headers,
            payload: { roundNumber: 1, count: 2 },
          }),
        ),
      );
      expect(
        draws.filter((response) => response.statusCode === 200),
      ).toHaveLength(1);
      expect(
        draws.filter((response) => response.statusCode === 409),
      ).toHaveLength(3);
      const draw = draws
        .find((response) => response.statusCode === 200)!
        .json();
      expect(
        (
          await first.app.inject({
            method: "POST",
            url: `${base}/reveal`,
            headers,
            payload: { roundNumber: 1 },
          })
        ).statusCode,
      ).toBe(409);
      expect((await first.app.inject(`${base}/history`)).json()).toEqual({
        rounds: [],
      });
      await first.app.close();
      const second = instance();
      await second.app.listen({ host: "127.0.0.1", port: 0 });
      expect((await second.app.inject(`${base}/public`)).json()).toMatchObject({
        state: "drawing",
        totalParticipants: 2,
        currentRound: 1,
      });
      expect(
        (await second.app.inject({ url: `${base}/admin`, headers })).statusCode,
      ).toBe(200);
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          Math.max(0, Date.parse(draw.revealAt) - Date.now()) + 30,
        ),
      );
      expect((await second.app.inject(`${base}/history`)).json()).toEqual({
        rounds: [],
      });
      expect(
        (
          await second.app.inject(`${base}/result?participantId=${alice.id}`)
        ).json(),
      ).toMatchObject({ hasWon: false });
      const revealed = await second.app.inject({
        method: "POST",
        url: `${base}/reveal`,
        headers,
        payload: { roundNumber: 1 },
      });
      expect(revealed.statusCode).toBe(200);
      expect(new Set(revealed.json().winnerParticipantIds).size).toBe(2);
      await second.app.close();
      const third = instance();
      expect(
        (await third.app.inject(`${base}/history`)).json().rounds,
      ).toHaveLength(1);
      expect(
        (
          await third.app.inject(`${base}/result?participantId=${alice.id}`)
        ).json(),
      ).toMatchObject({ hasWon: true });
      expect(
        (
          await third.app.inject({
            method: "POST",
            url: `${base}/reveal`,
            headers,
            payload: { roundNumber: 1 },
          })
        ).json(),
      ).toEqual(revealed.json());
      expect(
        (
          await third.app.inject({
            method: "POST",
            url: `${base}/draw`,
            headers,
            payload: { roundNumber: 2, count: 1 },
          })
        ).statusCode,
      ).toBe(409);
      const audit = await third.database.pool.query(
        "SELECT action, count(*)::int AS count FROM audit_logs WHERE session_id = $1 GROUP BY action",
        [session.id],
      );
      expect(audit.rows).toEqual(
        expect.arrayContaining([
          { action: "raffle.draw", count: 1 },
          { action: "raffle.reveal", count: 1 },
        ]),
      );
    }, 20000);
  },
);
