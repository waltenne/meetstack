import { afterEach, describe, expect, it, vi } from "vitest";
import { io, type Socket } from "socket.io-client";
import { PublicUrlResolver } from "@meetstack/core/server";
import { InMemorySessionStore } from "@meetstack/core";
import { buildServer } from "../src/server.js";
import {
  presentationApi,
  connectPresentationSocket,
} from "../../../modules/live-presentations/src/presentation/client.js";

const apps: ReturnType<typeof buildServer>[] = [];
const sockets: Socket[] = [];
const disconnects: Array<() => void> = [];
afterEach(async () => {
  disconnects.splice(0).forEach((disconnect) => disconnect());
  sockets.splice(0).forEach((socket) => socket.disconnect());
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.unstubAllGlobals();
});
async function setup(resolver = new PublicUrlResolver()) {
  const store = new InMemorySessionStore();
  const app = buildServer({ publicUrlResolver: resolver, sessionStore: store });
  apps.push(app);
  const address = await app.listen({ port: 0, host: "127.0.0.1" });
  vi.stubGlobal("window", { location: { origin: address } });
  const created = await presentationApi.createDeck({
    title: "Isolated deck",
    author: "Host",
    targetDurationMinutes: 10,
    links: [],
    slides: [
      {
        id: "first",
        title: "First",
        order: 0,
        notes: "Private speaker note",
        content: "Public slide",
        visualType: "markdown",
        steps: [],
      },
    ],
  });
  const presentation = await presentationApi.createSession(
    created.id,
    created.hostToken,
  );
  const raffle = (
    await app.inject({
      method: "POST",
      url: "/api/raffle/sessions",
      payload: { title: "Isolated raffle" },
    })
  ).json();
  return { app, address, created, presentation, raffle, store };
}
function event(socket: Socket, name: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Missing event ${name}`)),
      3000,
    );
    socket.once(name, (value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}
function socketAt(address: string, auth: Record<string, unknown>) {
  const socket = io(address, {
    auth,
    autoConnect: false,
    reconnection: false,
    transports: ["websocket"],
  });
  sockets.push(socket);
  return socket;
}

describe("session security and frontend integration", () => {
  it("checks canonical tool identity in in-memory repositories", async () => {
    const { app, presentation, raffle, store } = await setup();
    const presentationRecord = (await store.findByPublicCode(
      presentation.code,
    ))!;
    const raffleRecord = (await store.findByPublicCode(raffle.code))!;
    await store.save({ ...presentationRecord, toolId: "live-raffle" });
    await store.save({ ...raffleRecord, toolId: "live-presentations" });
    expect(
      (await app.inject(`/api/presentations/${presentation.code}/public`))
        .statusCode,
    ).toBe(404);
    expect(
      (await app.inject(`/api/raffle/${raffle.code}/public`)).statusCode,
    ).toBe(404);
  });
  it("generates only participant QR URLs from configured origins, never host headers or secrets", async () => {
    const resolver = new PublicUrlResolver({
      mode: "named",
      publicUrl: "https://events.example.com",
    });
    const { app, presentation, raffle } = await setup(resolver);
    for (const session of [presentation, raffle]) {
      const endpoint = await app.inject({
        url: `/api/sessions/${session.code.toLowerCase()}/endpoint?hostToken=ignored`,
        headers: {
          host: "attacker.example.com",
          "x-forwarded-host": "attacker.example.com",
          authorization: `Bearer ${session.hostToken}`,
        },
      });
      expect(endpoint.statusCode).toBe(200);
      expect(endpoint.json()).toMatchObject({
        url: `https://events.example.com/session/${session.code}`,
        qrAvailable: true,
        isPublic: true,
        qrSvg: await resolver.qrCode(session.code, "svg"),
      });
      expect(endpoint.body).not.toMatch(
        /hostToken|attacker|\/remote\/|\/stage\//,
      );
      expect(endpoint.body.includes(session.hostToken)).toBe(false);
      const descriptor = (
        await app.inject(`/api/sessions/${session.code}`)
      ).json();
      expect(descriptor.toolId).toBe(
        session === presentation ? "live-presentations" : "live-raffle",
      );
      expect(descriptor).not.toHaveProperty("metadata");
    }
    expect(
      (await app.inject("/api/sessions/INVALID/endpoint")).statusCode,
    ).toBe(400);
    expect((await app.inject("/api/sessions/ZZZZZZ/endpoint")).statusCode).toBe(
      404,
    );
  });

  it("reports unavailable QR without guessing an origin and sanitizes unsafe configuration", async () => {
    const { app, presentation } = await setup();
    expect(
      (await app.inject(`/api/sessions/${presentation.code}/endpoint`)).json(),
    ).toMatchObject({ url: null, qrAvailable: false, qrSvg: null });
    const unsafe = buildServer({
      publicUrlResolver: new PublicUrlResolver({
        publicUrl: "https://events.example.com?hostToken=not-public",
      }),
    });
    apps.push(unsafe);
    const session = (
      await unsafe.inject({
        method: "POST",
        url: "/api/raffle/sessions",
        payload: { title: "Unsafe config" },
      })
    ).json();
    const denied = await unsafe.inject(
      `/api/sessions/${session.code}/endpoint`,
    );
    expect(denied.statusCode).toBe(503);
    expect(denied.body).not.toMatch(/not-public|hostToken|example.com/);
  });

  it("rejects cross-tool codes over HTTP and Socket.IO, unknown roles and client-selected rooms", async () => {
    const { app, address, presentation, raffle } = await setup();
    expect(
      (await app.inject(`/api/raffle/${presentation.code}/public`)).statusCode,
    ).toBe(404);
    expect(
      (await app.inject(`/api/presentations/${raffle.code}/public`)).statusCode,
    ).toBe(404);
    for (const [namespace, auth] of [
      ["", { code: presentation.code, role: "screen" }],
      [
        "",
        {
          code: presentation.code,
          role: "host",
          hostToken: presentation.hostToken,
        },
      ],
      ["/presentations", { code: raffle.code, role: "stage" }],
      [
        "/presentations",
        { code: raffle.code, role: "host", hostToken: raffle.hostToken },
      ],
      ["/presentations", { code: presentation.code, role: "admin" }],
      [
        "/presentations",
        {
          code: presentation.code,
          role: "stage",
          room: `presentation:${presentation.code}:host`,
        },
      ],
    ] as const) {
      const socket = socketAt(`${address}${namespace}`, auth);
      const rejected = event(socket, "connect_error");
      socket.connect();
      expect(await rejected).toMatchObject({
        message: "Acesso à sessão recusado",
      });
      expect(socket.connected).toBe(false);
    }
    const stage = socketAt(`${address}/presentations`, {
      code: presentation.code,
      role: "stage",
    });
    const initial = event(stage, "presentation:snapshot");
    stage.connect();
    expect(JSON.stringify(await initial)).not.toMatch(
      /Private speaker note|hostToken|speakerNotes/,
    );
    stage.emit("presentation:join", {
      code: presentation.code,
      role: "host",
      hostToken: presentation.hostToken,
    });
    stage.emit("join", `presentation:${presentation.code}:host`);
    const updated = event(stage, "presentation:snapshot");
    await presentationApi.blackout(presentation.code, presentation.hostToken, {
      isBlackout: true,
    });
    expect(JSON.stringify(await updated)).not.toMatch(
      /Private speaker note|hostToken|speakerNotes/,
    );
  });

  it("uses the real frontend client for authorized deck/session commands and private socket handshake", async () => {
    const { created, presentation } = await setup();
    expect(
      (await presentationApi.getDeck(created.id, created.hostToken)).id,
    ).toBe(created.id);
    expect(
      (
        await presentationApi.updateDeck(
          created.id,
          { title: "Updated" },
          created.hostToken,
        )
      ).title,
    ).toBe("Updated");
    await expect(presentationApi.createSession(created.id)).rejects.toThrow(
      "Token",
    );
    expect(
      (await presentationApi.getPublicDeck(presentation.code)).slides[0],
    ).not.toHaveProperty("notes");
    expect(
      (
        await presentationApi.getAdminSession(
          presentation.code,
          presentation.hostToken,
        )
      ).speakerNotes,
    ).toBe("Private speaker note");
    expect(
      (
        await presentationApi.navigate(
          presentation.code,
          presentation.hostToken,
          { slideIndex: 0 },
        )
      ).currentSlideIndex,
    ).toBe(0);
    expect(
      (
        await presentationApi.timer(presentation.code, presentation.hostToken, {
          action: "start",
        })
      ).isTimerRunning,
    ).toBe(true);
    expect(
      (await presentationApi.sendReaction(presentation.code, { emoji: "👏" }))
        .reactions["👏"],
    ).toBe(1);
    const state = await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Snapshot timeout")),
        3000,
      );
      disconnects.push(
        connectPresentationSocket(
          presentation.code,
          "host",
          presentation.hostToken,
          {
            onState: (snapshot) => {
              clearTimeout(timer);
              resolve(snapshot);
            },
            onError: (error) => {
              clearTimeout(timer);
              reject(error);
            },
          },
        ),
      );
    });
    expect(state).toMatchObject({ speakerNotes: "Private speaker note" });
    expect(
      (
        await presentationApi.finishSession(
          presentation.code,
          presentation.hostToken,
        )
      ).isPresenting,
    ).toBe(false);
    const composed = await presentationApi.createSession(created.deck);
    expect((await presentationApi.getPublicSession(composed.code)).code).toBe(
      composed.code,
    );
  });
});
