import { afterEach, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import { InMemorySessionStore } from "@meetstack/core";
import {
  InMemoryLiveRaffleRepository,
  LiveRaffleService,
} from "@meetstack/module-live-raffle/server";
import { buildServer } from "../src/server.js";

const apps: ReturnType<typeof buildServer>[] = [];
const sockets: Socket[] = [];
afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.disconnect();
  for (const app of apps.splice(0)) await app.close();
});

function setup() {
  let now = Date.now();
  const sessionStore = new InMemorySessionStore();
  const service = new LiveRaffleService(
    new InMemoryLiveRaffleRepository(sessionStore, () => now),
  );
  const app = buildServer({ sessionStore, raffleService: service });
  apps.push(app);
  return {
    app,
    advance: () => {
      now += 5001;
    },
  };
}

async function create(app: ReturnType<typeof buildServer>) {
  const response = await app.inject({
    method: "POST",
    url: "/api/raffle/sessions",
    payload: { title: "Live meetup" },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string; code: string; hostToken: string }>();
}

function event(socket: Socket, name: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timeout waiting for ${name}`));
    }, 3000);
    const handler = (payload: Record<string, unknown>) => {
      clearTimeout(timeout);
      resolve(payload);
    };
    socket.once(name, handler);
  });
}

describe("Live Raffle HTTP", () => {
  it("protects every host route and rejects cross-session credentials", async () => {
    const { app } = setup();
    const session = await create(app);
    const foreign = await create(app);
    for (const route of [
      { method: "GET" as const, path: "admin", payload: undefined },
      {
        method: "POST" as const,
        path: "registration",
        payload: { state: "closed" },
      },
      {
        method: "POST" as const,
        path: "draw",
        payload: { roundNumber: 1, count: 1 },
      },
      { method: "POST" as const, path: "reveal", payload: { roundNumber: 1 } },
    ]) {
      const request = {
        method: route.method,
        url: `/api/raffle/${session.code}/${route.path}`,
        payload: route.payload,
      };
      expect((await app.inject(request)).statusCode).toBe(401);
      expect(
        (
          await app.inject({
            ...request,
            headers: { authorization: `Bearer ${foreign.hostToken}` },
          })
        ).statusCode,
      ).toBe(403);
    }
    expect(
      (
        await app.inject({
          url: `/api/raffle/${session.code}/admin`,
          headers: { authorization: `Bearer ${session.hostToken}` },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: `/api/sessions/${session.code}` })).json(),
    ).toHaveProperty("id", session.id);
  });

  it("handles concurrent enrollment/draw, preserves reveal delay and serves only public data", async () => {
    const { app, advance } = setup();
    const session = await create(app);
    const headers = { authorization: `Bearer ${session.hostToken}` };
    const base = `/api/raffle/${session.code}`;
    const entries = await Promise.all(
      Array.from({ length: 10 }, () =>
        app.inject({
          method: "POST",
          url: `${base}/participants`,
          payload: { name: " Alice ", phone: "11999991234" },
        }),
      ),
    );
    expect(entries.filter((entry) => entry.statusCode === 201)).toHaveLength(1);
    expect(entries.filter((entry) => entry.statusCode === 200)).toHaveLength(9);
    const participant = entries[0]!.json();
    const snapshot = (await app.inject(`${base}/public`)).json();
    expect(snapshot).toMatchObject({ totalParticipants: 1, currentRound: 0 });
    expect(JSON.stringify(snapshot)).not.toMatch(
      /hostToken|phoneHash|11999991234/,
    );
    const draws = await Promise.all(
      Array.from({ length: 4 }, () =>
        app.inject({
          method: "POST",
          url: `${base}/draw`,
          headers,
          payload: { roundNumber: 1, count: 1 },
        }),
      ),
    );
    expect(draws.filter((draw) => draw.statusCode === 200)).toHaveLength(1);
    expect(draws.filter((draw) => draw.statusCode === 409)).toHaveLength(3);
    const draw = draws.find((entry) => entry.statusCode === 200)!.json();
    expect(Object.keys(draw).sort()).toEqual([
      "drawnAt",
      "revealAt",
      "roundNumber",
    ]);
    expect(Date.parse(draw.revealAt) - Date.parse(draw.drawnAt)).toBe(5000);
    expect((await app.inject(`${base}/history`)).json()).toEqual({
      rounds: [],
    });
    expect(
      (
        await app.inject(`${base}/result?participantId=${participant.id}`)
      ).json(),
    ).toMatchObject({ hasWon: false });
    expect(
      (
        await app.inject({
          method: "POST",
          url: `${base}/reveal`,
          headers,
          payload: { roundNumber: 1 },
        })
      ).statusCode,
    ).toBe(409);
    advance();
    const reveal = await app.inject({
      method: "POST",
      url: `${base}/reveal`,
      headers,
      payload: { roundNumber: 1 },
    });
    expect(reveal.statusCode).toBe(200);
    expect(reveal.json().winners).toEqual([
      { id: participant.id, name: "Alice" },
    ]);
    expect((await app.inject(`${base}/history`)).json().rounds).toHaveLength(1);
    expect(
      (
        await app.inject(`${base}/result?participantId=${participant.id}`)
      ).json(),
    ).toMatchObject({ hasWon: true });
  });

  it("validates inputs and enforces registration quotas without Redis", async () => {
    const { app } = setup();
    const session = await create(app);
    const url = `/api/raffle/${session.code}/participants`;
    expect(
      (
        await app.inject({
          method: "POST",
          url,
          payload: { name: "A", phone: "invalid" },
        })
      ).statusCode,
    ).toBe(400);
    for (let index = 0; index < 59; index++)
      await app.inject({ method: "POST", url, payload: { name: "Alice" } });
    const blocked = await app.inject({
      method: "POST",
      url,
      payload: { name: "Alice" },
    });
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  });
});

describe("Live Raffle Socket.IO", () => {
  it("authenticates host joins, emits snapshots and withholds winners until explicit reveal", async () => {
    const { app, advance } = setup();
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const session = await create(app);
    const other = await create(app);
    const invalid = io(address, {
      auth: { code: session.code, role: "host", hostToken: other.hostToken },
      autoConnect: false,
      reconnection: false,
    });
    sockets.push(invalid);
    const denied = event(invalid, "connect_error");
    invalid.connect();
    await expect(denied).resolves.toHaveProperty(
      "message",
      "Acesso à sessão recusado",
    );
    const screen = io(address, {
      auth: { code: session.code, role: "screen" },
      autoConnect: false,
      reconnection: false,
    });
    sockets.push(screen);
    const snapshotEvent = event(screen, "raffle:snapshot");
    screen.connect();
    expect(await snapshotEvent).toMatchObject({
      code: session.code,
      rounds: [],
      totalParticipants: 0,
    });
    const host = io(address, {
      auth: { code: session.code, role: "host", hostToken: session.hostToken },
      autoConnect: false,
      reconnection: false,
    });
    sockets.push(host);
    const hostSnapshot = event(host, "raffle:snapshot");
    host.connect();
    await hostSnapshot;
    const joined = event(screen, "participant:joined");
    await app.inject({
      method: "POST",
      url: `/api/raffle/${session.code}/participants`,
      payload: { name: "Alice" },
    });
    expect(await joined).toEqual({ count: 1, participantName: "Alice" });
    const winners: unknown[] = [];
    screen.on("raffle:winners", (payload) => winners.push(payload));
    const countdown = event(screen, "raffle:countdown");
    const headers = { authorization: `Bearer ${session.hostToken}` };
    await app.inject({
      method: "POST",
      url: `/api/raffle/${session.code}/draw`,
      headers,
      payload: { roundNumber: 1, count: 1 },
    });
    expect(await countdown).toMatchObject({
      roundNumber: 1,
      durationSeconds: 5,
    });
    expect(winners).toEqual([]);
    await app.inject({
      method: "POST",
      url: `/api/raffle/${session.code}/reveal`,
      headers,
      payload: { roundNumber: 1 },
    });
    expect(winners).toEqual([]);
    advance();
    const revealed = event(screen, "raffle:winners");
    await app.inject({
      method: "POST",
      url: `/api/raffle/${session.code}/reveal`,
      headers,
      payload: { roundNumber: 1 },
    });
    expect(await revealed).toMatchObject({
      roundNumber: 1,
      winners: [{ name: "Alice" }],
    });
    screen.disconnect();
    const restored = event(screen, "raffle:snapshot");
    screen.connect();
    expect((await restored).rounds).toHaveLength(1);
  });
});
