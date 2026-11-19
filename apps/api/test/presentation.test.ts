import { afterEach, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import { InMemorySessionStore } from "@meetstack/core";
import {
  createDatabase,
  InMemoryPresentationRepository,
  PostgresPresentationRepository,
} from "@meetstack/core/server";
import { LivePresentationService } from "@meetstack/module-live-presentations/server";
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
  const repository = new InMemoryPresentationRepository(sessionStore);
  const service = new LivePresentationService(repository, () => now);
  const app = buildServer({ sessionStore, presentationService: service });
  apps.push(app);
  return {
    app,
    service,
    advance: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}

async function create(app: ReturnType<typeof buildServer>) {
  const deckResponse = await app.inject({
    method: "POST",
    url: "/api/presentations/decks",
    payload: {
      title: "MeetStack live",
      slides: [
        {
          id: "first",
          order: 0,
          title: "First",
          notes: "SECRET SPEAKER NOTES",
          steps: [{ id: "step", order: 0, content: "Step" }],
        },
        { id: "second", order: 1, title: "Second", notes: "SECRET NEXT NOTES" },
      ],
      links: [
        {
          id: "link",
          title: "Private link",
          url: "https://example.com/unreleased",
        },
      ],
    },
  });
  expect(deckResponse.statusCode).toBe(201);
  const deck = deckResponse.json();
  const sessionResponse = await app.inject({
    method: "POST",
    url: "/api/presentations/sessions",
    payload: { deckId: deck.id },
    headers: { authorization: `Bearer ${deck.hostToken}` },
  });
  expect(sessionResponse.statusCode).toBe(201);
  const session = sessionResponse.json<{
    id: string;
    code: string;
    hostToken: string;
  }>();
  expect(session.hostToken).toMatch(/^[a-f0-9]{64}$/);
  return {
    ...session,
    deck,
    base: `/api/presentations/${session.code}`,
    headers: { authorization: `Bearer ${session.hostToken}` },
  };
}

function event(socket: Socket, name: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timeout ${name}`));
    }, 3000);
    const handler = (value: Record<string, unknown>) => {
      clearTimeout(timer);
      resolve(value);
    };
    socket.once(name, handler);
  });
}

describe("Live Presentations HTTP and Socket.IO", () => {
  it("protects host actions and deck content against missing, invalid and foreign credentials", async () => {
    const { app } = setup();
    const session = await create(app);
    const foreign = await create(app);
    for (const route of [
      { method: "GET" as const, url: `${session.base}/admin` },
      {
        method: "GET" as const,
        url: `/api/presentations/decks/${session.deck.id}`,
      },
      {
        method: "PUT" as const,
        url: `/api/presentations/decks/${session.deck.id}`,
        payload: { title: "Edit" },
      },
      {
        method: "POST" as const,
        url: `${session.base}/nav`,
        payload: { slideIndex: 1 },
      },
      {
        method: "POST" as const,
        url: `${session.base}/blackout`,
        payload: { isBlackout: true },
      },
      {
        method: "POST" as const,
        url: `${session.base}/timer`,
        payload: { action: "start" },
      },
      {
        method: "POST" as const,
        url: `${session.base}/links`,
        payload: { linkId: "link", released: true },
      },
      { method: "POST" as const, url: `${session.base}/end` },
    ]) {
      expect((await app.inject(route)).statusCode).toBe(401);
      expect(
        (await app.inject({ ...route, headers: foreign.headers })).statusCode,
      ).toBe(403);
    }
    for (const path of ["public", "deck"]) {
      const response = await app.inject(`${session.base}/${path}`);
      expect(response.statusCode).toBe(200);
      expect(response.body).not.toMatch(
        /SECRET|speakerNotes|hostToken|unreleased/,
      );
    }
    expect(
      (
        await app.inject({
          url: `${session.base}/admin`,
          headers: session.headers,
        })
      ).json().speakerNotes,
    ).toBe("SECRET SPEAKER NOTES");
  });

  it("enforces navigation boundaries, server timer, link release and terminal state", async () => {
    const { app, advance } = setup();
    const session = await create(app);
    const command = (path: string, payload: unknown) =>
      app.inject({
        method: "POST",
        url: `${session.base}/${path}`,
        headers: session.headers,
        payload,
      });
    expect((await command("nav", { slideIndex: 50 })).statusCode).toBe(409);
    expect(
      (await command("nav", { slideIndex: 0, stepIndex: 2 })).statusCode,
    ).toBe(409);
    expect((await command("nav", { slideIndex: -1 })).statusCode).toBe(400);
    expect(
      (await command("nav", { slideIndex: 0, stepIndex: 1 })).statusCode,
    ).toBe(200);
    await command("timer", { action: "start", elapsedSeconds: 999999 });
    advance(5100);
    expect(
      (await app.inject(`${session.base}/public`)).json().elapsedSeconds,
    ).toBe(5);
    await command("timer", { action: "pause" });
    advance(5000);
    expect(
      (await app.inject(`${session.base}/public`)).json().elapsedSeconds,
    ).toBe(5);
    await command("links", { linkId: "link", released: true });
    expect(
      (await app.inject(`${session.base}/public`)).json().activeLinks,
    ).toHaveLength(1);
    await command("end", {});
    expect((await command("nav", { slideIndex: 1 })).statusCode).toBe(409);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `${session.base}/reactions`,
          payload: { emoji: "👏" },
        })
      ).statusCode,
    ).toBe(409);
  });

  it("serializes concurrent reactions and enforces the offline rate limiter", async () => {
    const { app } = setup();
    const session = await create(app);
    const responses = await Promise.all(
      Array.from({ length: 30 }, () =>
        app.inject({
          method: "POST",
          url: `${session.base}/reactions`,
          payload: { emoji: "👏" },
        }),
      ),
    );
    expect(responses.every((response) => response.statusCode === 200)).toBe(
      true,
    );
    expect(
      (await app.inject(`${session.base}/public`)).json().reactions["👏"],
    ).toBe(30);
    const blocked = await app.inject({
      method: "POST",
      url: `${session.base}/reactions`,
      payload: { emoji: "👏" },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("isolates socket rooms and notes, rejects fake hosts, and resynchronizes on reconnect", async () => {
    const { app } = setup();
    const session = await create(app);
    const foreign = await create(app);
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const connect = (role: string, hostToken?: string, code = session.code) => {
      const socket = io(`${address}/presentations`, {
        auth: { code, role, hostToken },
        transports: ["websocket"],
        autoConnect: false,
        reconnection: false,
      });
      sockets.push(socket);
      return socket;
    };
    const invalid = connect("host");
    const rejected = event(invalid, "connect_error");
    invalid.connect();
    await rejected;
    const wrongHost = connect("host", foreign.hostToken);
    const wrongRejected = event(wrongHost, "connect_error");
    wrongHost.connect();
    await wrongRejected;
    const otherStage = connect("stage", undefined, foreign.code);
    const otherInitial = event(otherStage, "presentation:snapshot");
    otherStage.connect();
    await otherInitial;
    const otherUpdates: unknown[] = [];
    otherStage.on("presentation:snapshot", (state: unknown) =>
      otherUpdates.push(state),
    );
    const stage = connect("stage");
    const initial = event(stage, "presentation:snapshot");
    stage.connect();
    expect(JSON.stringify(await initial)).not.toMatch(
      /SECRET|speakerNotes|hostToken/,
    );
    const host = connect("host", session.hostToken);
    const privateInitial = event(host, "presentation:snapshot");
    host.connect();
    expect((await privateInitial).speakerNotes).toBe("SECRET SPEAKER NOTES");
    const publicUpdate = event(stage, "presentation:snapshot");
    const privateUpdate = event(host, "presentation:snapshot");
    await app.inject({
      method: "POST",
      url: `${session.base}/nav`,
      headers: session.headers,
      payload: { slideIndex: 1 },
    });
    expect(await publicUpdate).toMatchObject({ currentSlideIndex: 1 });
    expect((await privateUpdate).speakerNotes).toBe("SECRET NEXT NOTES");
    expect(otherUpdates).toEqual([]);
    stage.emit("presentation:nav", { slideIndex: 0 });
    expect(
      (await app.inject(`${session.base}/public`)).json().currentSlideIndex,
    ).toBe(1);
    stage.disconnect();
    const resumed = event(stage, "presentation:snapshot");
    stage.connect();
    expect(await resumed).toMatchObject({ currentSlideIndex: 1 });
    const burst = event(stage, "presentation:reaction_burst");
    await app.inject({
      method: "POST",
      url: `${session.base}/reactions`,
      payload: { emoji: "🔥" },
    });
    expect(await burst).toMatchObject({ reactions: { "🔥": 1 } });
    expect(otherUpdates).toEqual([]);
  });
});

describe.skipIf(!process.env.MEETSTACK_TEST_DATABASE_URL)(
  "Live Presentations PostgreSQL restart",
  () => {
    it("persists authorization and committed state across API instances", async () => {
      const database = createDatabase({
        connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
      });
      const repository = new PostgresPresentationRepository(database.db);
      const service = new LivePresentationService(repository);
      const first = buildServer({ presentationService: service });
      apps.push(first);
      const session = await create(first);
      try {
        const commands = await Promise.all(
          Array.from({ length: 12 }, () =>
            first.inject({
              method: "POST",
              url: `${session.base}/reactions`,
              payload: { emoji: "👏" },
            }),
          ),
        );
        expect(commands.every((response) => response.statusCode === 200)).toBe(
          true,
        );
        await first.inject({
          method: "POST",
          url: `${session.base}/nav`,
          headers: session.headers,
          payload: { slideIndex: 1 },
        });
        await first.close();
        apps.splice(apps.indexOf(first), 1);
        const second = buildServer({
          presentationService: new LivePresentationService(
            new PostgresPresentationRepository(database.db),
          ),
        });
        apps.push(second);
        expect(
          (await second.inject(`${session.base}/public`)).json(),
        ).toMatchObject({ currentSlideIndex: 1, reactions: { "👏": 12 } });
        expect(
          (
            await second.inject({
              url: `${session.base}/admin`,
              headers: session.headers,
            })
          ).json().speakerNotes,
        ).toBe("SECRET NEXT NOTES");
        const record = await repository.getSession(session.code);
        expect(record?.hostTokenHash).not.toBe(session.hostToken);
      } finally {
        await database.pool.query("DELETE FROM sessions WHERE id = $1", [
          session.id,
        ]);
        await database.pool.query(
          "DELETE FROM presentation_decks WHERE id = $1",
          [session.deck.id],
        );
        await database.close();
      }
    });
  },
);
