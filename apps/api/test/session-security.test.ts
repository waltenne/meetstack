import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";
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
  const admin = await bootstrapAdminSession(app);
  const originalFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (
      url.origin !== address ||
      !(
        url.pathname.startsWith("/api/presentations/decks") ||
        url.pathname === "/api/presentations/sessions"
      )
    )
      return originalFetch(input, init);
    const headers = new Headers(init?.headers);
    for (const [key, value] of Object.entries(admin.headers))
      headers.set(key, value);
    return originalFetch(input, { ...init, headers });
  });
  const created = await presentationApi.createDeck({
    title: "Isolated deck",
    author: "Host",
    source: "pdf",
    conversionStatus: "idle",
    offlineReady: false,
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
      headers: admin.headers,
      payload: { title: "Isolated raffle" },
    })
  ).json();
  return { app, address, created, presentation, raffle, store, admin };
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
function socketAt(
  address: string,
  auth: Record<string, unknown>,
  cookie?: string,
) {
  const socket = io(address, {
    auth,
    extraHeaders: cookie ? { cookie } : undefined,
    autoConnect: false,
    reconnection: false,
    transports: ["websocket"],
  });
  sockets.push(socket);
  return socket;
}

describe("session security and frontend integration", () => {
  it.each([
    ["presentations", "/presentations", "stage"],
    ["draws", "", "screen"],
  ] as const)(
    "revokes delegated %s hosts without interrupting public sockets",
    async (key, namespace, role) => {
      const { app, address, presentation, raffle, admin } = await setup();
      const { code, hostToken } = key === "draws" ? raffle : presentation;
      const host = { code, hostToken, role: "host" };
      const url = address + namespace;
      app.featureAccess.updateConfiguration(key, { allowed: true });
      const delegated = socketAt(url, host);
      const screen = socketAt(url, { code, role });
      for (const socket of [delegated, screen]) {
        const connected = event(socket, "connect");
        socket.connect();
        await connected;
      }

      const revoked = event(delegated, "disconnect");
      app.featureAccess.updateConfiguration(key, { allowed: false });
      await revoked;
      expect(screen.connected).toBe(true);
      const rejected = event(delegated, "connect_error");
      delegated.connect();
      await rejected;
      expect(delegated.connected).toBe(false);

      const authenticated = socketAt(url, host, admin.cookie);
      const connected = event(authenticated, "connect");
      authenticated.connect();
      await connected;
      expect(authenticated.connected).toBe(true);
      const freshScreen = socketAt(url, { code, role });
      const publicConnection = event(freshScreen, "connect");
      freshScreen.connect();
      await publicConnection;
    },
  );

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
        headers: (await bootstrapAdminSession(unsafe)).headers,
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

  it("returns 401 on protected auth and admin routes when unauthenticated or with an invalid session cookie", async () => {
    const app = buildServer();
    apps.push(app);
    await app.ready();
    await bootstrapAdminSession(app);

    const unauthAdmin = await app.inject({
      method: "GET",
      url: "/api/auth/users",
    });
    expect(unauthAdmin.statusCode).toBe(401);

    const invalidCookieAdmin = await app.inject({
      method: "GET",
      url: "/api/auth/users",
      headers: { cookie: "meetstack_session=invalid-token-value" },
    });
    expect(invalidCookieAdmin.statusCode).toBe(401);

    const unauthMe = await app.inject({
      method: "GET",
      url: "/api/auth/me",
    });
    expect(unauthMe.statusCode).toBe(401);
  });

  it("allows paired remoteToken to read admin snapshot, denies /end and /pair/revoke, and blocks after revocation", async () => {
    const { app, presentation } = await setup();
    const admin = await bootstrapAdminSession(app);

    const pairRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/pair`,
      headers: {
        ...admin.headers,
        authorization: `Bearer ${presentation.hostToken}`,
      },
      payload: {},
    });
    expect(pairRes.statusCode).toBe(201);
    const { pairingCode } = pairRes.json() as { pairingCode: string };

    const exchangeRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/pair/exchange`,
      payload: { pairingCode },
    });
    expect(exchangeRes.statusCode).toBe(200);
    const { remoteToken } = exchangeRes.json() as { remoteToken: string };

    // Paired remoteToken can read admin snapshot and execute remote control commands
    const adminRes = await app.inject({
      method: "GET",
      url: `/api/presentations/${presentation.code}/admin`,
      headers: { authorization: `Bearer ${remoteToken}` },
    });
    expect(adminRes.statusCode).toBe(200);

    const navRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/nav`,
      headers: { authorization: `Bearer ${remoteToken}` },
      payload: { slideIndex: 0, stepIndex: 0 },
    });
    expect(navRes.statusCode).toBe(200);

    const blackoutRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/blackout`,
      headers: { authorization: `Bearer ${remoteToken}` },
      payload: { isBlackout: true },
    });
    expect(blackoutRes.statusCode).toBe(200);

    // Paired remoteToken cannot end session or revoke pairing
    const endRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/end`,
      headers: { authorization: `Bearer ${remoteToken}` },
    });
    expect(endRes.statusCode).toBe(403);

    const selfRevokeRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/pair/revoke`,
      headers: { authorization: `Bearer ${remoteToken}` },
      payload: {},
    });
    expect([401, 403]).toContain(selfRevokeRes.statusCode);

    // Host revokes pairing -> remoteToken is immediately rejected on /admin
    const revokeRes = await app.inject({
      method: "POST",
      url: `/api/presentations/${presentation.code}/pair/revoke`,
      headers: {
        ...admin.headers,
        authorization: `Bearer ${presentation.hostToken}`,
      },
      payload: { remoteToken },
    });
    expect(revokeRes.statusCode).toBe(200);

    const postRevokeAdmin = await app.inject({
      method: "GET",
      url: `/api/presentations/${presentation.code}/admin`,
      headers: { authorization: `Bearer ${remoteToken}` },
    });
    expect(postRevokeAdmin.statusCode).toBe(403);
  });
});
