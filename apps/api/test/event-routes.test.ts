import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import {
  bootstrapAdminSession,
  loginTestUser,
  type TestAuthSession,
} from "./helpers/auth-test-helper.js";

describe("Wave 7 PR 2 — Event HTTP API, RBAC, Session Binding & Public Projection", () => {
  let app: FastifyInstance;
  let admin: TestAuthSession;
  let viewer: TestAuthSession;

  beforeAll(async () => {
    app = buildServer();
    await app.ready();
    admin = await bootstrapAdminSession(app);

    // Create a viewer user via admin API
    const createViewerRes = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: admin.headers,
      payload: {
        name: "Event Viewer",
        email: "viewer@meetstack.test",
        password: "ViewerPassword#2026!",
        role: "viewer",
        mustChangePassword: false,
      },
    });
    expect(createViewerRes.statusCode).toBe(201);
    viewer = await loginTestUser(
      app,
      "viewer@meetstack.test",
      "ViewerPassword#2026!",
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("enforces authentication and RBAC on event management endpoints", async () => {
    // Unauthenticated
    const unauthList = await app.inject({ method: "GET", url: "/api/events" });
    expect(unauthList.statusCode).toBe(401);

    const unauthCreate = await app.inject({
      method: "POST",
      url: "/api/events",
      payload: { slug: "unauth-event", name: "Unauth Event" },
    });
    expect(unauthCreate.statusCode).toBe(401);

    // Viewer can read, cannot create
    const viewerList = await app.inject({
      method: "GET",
      url: "/api/events",
      headers: viewer.headers,
    });
    expect(viewerList.statusCode).toBe(200);

    const viewerCreate = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: viewer.headers,
      payload: { slug: "viewer-denied", name: "Viewer Denied" },
    });
    expect(viewerCreate.statusCode).toBe(403);
  });

  it("rejects unsafe branding URLs and accepts safe local/HTTPS/LAN URLs", async () => {
    const unsafeUrls = [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "//evil.example/logo.png",
      "https://user:pass@evil.example/logo.png",
      "/assets/../../etc/passwd",
    ];

    for (const badUrl of unsafeUrls) {
      const res = await app.inject({
        method: "POST",
        url: "/api/events",
        headers: admin.headers,
        payload: {
          slug: "bad-branding-test",
          name: "Bad Branding",
          branding: { logoUrl: badUrl },
        },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe("EVENT_VALIDATION_ERROR");
    }

    const goodRes = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: admin.headers,
      payload: {
        slug: "devopsdays-gyn-2026",
        name: "DevOpsDays Goiânia 2026",
        branding: {
          logoUrl: "/assets/devopsdays-logo.png",
          coverUrl: "https://cdn.meetstack.dev/cover.png",
        },
      },
    });
    expect(goodRes.statusCode).toBe(201);
    const body = goodRes.json();
    expect(body.event.slug).toBe("devopsdays-gyn-2026");
    expect(body.defaultChannel.slug).toBe("main-stage");
  });

  it("validates real session existence, optimistic concurrency, IDOR isolation, and public projection", async () => {
    // 1. Create event A (draft) and event B (live)
    const createA = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: admin.headers,
      payload: {
        slug: "portera-day-2026",
        name: "Portera Day 2026",
        status: "draft",
      },
    });
    expect(createA.statusCode).toBe(201);
    const { event: eventA, defaultChannel: channelA } = createA.json();

    const createB = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: admin.headers,
      payload: {
        slug: "meetup-goiania-2026",
        name: "Meetup Goiânia 2026",
        status: "live",
      },
    });
    expect(createB.statusCode).toBe(201);
    const { event: eventB, defaultChannel: channelB } = createB.json();

    // Draft event is NOT publicly exposed
    const draftPublic = await app.inject({
      method: "GET",
      url: "/api/events/public/portera-day-2026",
    });
    expect(draftPublic.statusCode).toBe(404);

    // Transition event A draft -> live
    const goLive = await app.inject({
      method: "PATCH",
      url: `/api/events/${eventA.id}`,
      headers: admin.headers,
      payload: { status: "live" },
    });
    expect(goLive.statusCode).toBe(200);
    expect(goLive.json().event.status).toBe("live");

    // Invalid transition live -> draft
    const invalidTransition = await app.inject({
      method: "PATCH",
      url: `/api/events/${eventA.id}`,
      headers: admin.headers,
      payload: { status: "draft" },
    });
    expect(invalidTransition.statusCode).toBe(409);

    // 2. Reject binding a non-existent raffle session
    const missingSessionBind = await app.inject({
      method: "POST",
      url: `/api/events/${eventA.id}/bindings`,
      headers: admin.headers,
      payload: {
        channelId: channelA.id,
        moduleType: "live-raffle",
        sessionCode: "NONEXISTENT99",
        title: "Ghost Raffle",
        isPublic: true,
      },
    });
    expect(missingSessionBind.statusCode).toBe(404);
    expect(missingSessionBind.json().code).toBe("SESSION_NOT_FOUND");

    // 3. Create a real live-raffle session and bind it to event A
    const raffleRes = await app.inject({
      method: "POST",
      url: "/api/raffle/sessions",
      headers: admin.headers,
      payload: { title: "Sorteio de Encerramento" },
    });
    expect(raffleRes.statusCode).toBe(201);
    const raffle = raffleRes.json() as { code: string; hostToken: string };

    const bindRes = await app.inject({
      method: "POST",
      url: `/api/events/${eventA.id}/bindings`,
      headers: admin.headers,
      payload: {
        channelId: channelA.id,
        moduleType: "live-raffle",
        sessionCode: raffle.code,
        title: "Sorteio de Encerramento",
        isPublic: true,
      },
    });
    expect(bindRes.statusCode).toBe(201);
    const { binding } = bindRes.json();

    // 4. Cross-event IDOR: cannot activate event A's binding on event B's channel
    const idorActivate = await app.inject({
      method: "PUT",
      url: `/api/events/${eventB.id}/channels/${channelB.id}/active`,
      headers: admin.headers,
      payload: { bindingId: binding.id, expectedRevision: 0 },
    });
    expect(idorActivate.statusCode).toBe(404);

    // 5. Viewer cannot activate activity
    const viewerActivate = await app.inject({
      method: "PUT",
      url: `/api/events/${eventA.id}/channels/${channelA.id}/active`,
      headers: viewer.headers,
      payload: { bindingId: binding.id, expectedRevision: 0 },
    });
    expect(viewerActivate.statusCode).toBe(403);

    // 6. Activate with optimistic concurrency (revision 0 -> 1)
    const activateOk = await app.inject({
      method: "PUT",
      url: `/api/events/${eventA.id}/channels/${channelA.id}/active`,
      headers: admin.headers,
      payload: { bindingId: binding.id, expectedRevision: 0 },
    });
    expect(activateOk.statusCode).toBe(200);
    expect(activateOk.json().channel.revision).toBe(1);
    expect(activateOk.json().channel.activeBindingId).toBe(binding.id);

    // Stale revision 0 -> 409 Conflict
    const activateStale = await app.inject({
      method: "PUT",
      url: `/api/events/${eventA.id}/channels/${channelA.id}/active`,
      headers: admin.headers,
      payload: { bindingId: null, expectedRevision: 0 },
    });
    expect(activateStale.statusCode).toBe(409);
    expect(activateStale.json().code).toBe("EVENT_CONFLICT");

    // 7. Public projection exposes active activity without leaking tokens
    const publicRes = await app.inject({
      method: "GET",
      url: "/api/events/public/portera-day-2026",
    });
    expect(publicRes.statusCode).toBe(200);
    const publicBody = publicRes.json();
    expect(publicBody.slug).toBe("portera-day-2026");
    expect(publicBody.channels[0].activeActivity).toEqual({
      bindingId: binding.id,
      moduleType: "live-raffle",
      sessionCode: raffle.code,
      title: "Sorteio de Encerramento",
    });
    expect(JSON.stringify(publicBody)).not.toContain(raffle.hostToken);

    // 8. Deactivate with revision 1 -> 2
    const deactivateOk = await app.inject({
      method: "PUT",
      url: `/api/events/${eventA.id}/channels/${channelA.id}/active`,
      headers: admin.headers,
      payload: { bindingId: null, expectedRevision: 1 },
    });
    expect(deactivateOk.statusCode).toBe(200);
    expect(deactivateOk.json().channel.revision).toBe(2);
    expect(deactivateOk.json().channel.activeBindingId).toBeNull();

    // 9. Unbind session -> 204
    const unbindRes = await app.inject({
      method: "DELETE",
      url: `/api/events/${eventA.id}/bindings/${binding.id}`,
      headers: admin.headers,
    });
    expect(unbindRes.statusCode).toBe(204);
  });

  it("enforces host operate role, invalid moduleType 400, PATCH branding validation, private bindings, cross-channel IDOR, and all 5 module resolvers", async () => {
    // Create a host user (has events.read + events.operate, NOT events.manage)
    const createHostRes = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: admin.headers,
      payload: {
        name: "Stage Host",
        email: "host-events@meetstack.test",
        password: "HostPassword#2026!",
        role: "host",
        mustChangePassword: false,
      },
    });
    expect(createHostRes.statusCode).toBe(201);
    const host = await loginTestUser(
      app,
      "host-events@meetstack.test",
      "HostPassword#2026!",
    );

    // Host cannot create events (403)
    const hostCreate = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: host.headers,
      payload: { slug: "host-forbidden", name: "Host Forbidden" },
    });
    expect(hostCreate.statusCode).toBe(403);

    // Admin creates event + second channel
    const createEvt = await app.inject({
      method: "POST",
      url: "/api/events",
      headers: admin.headers,
      payload: {
        slug: "multi-track-2026",
        name: "Multi Track 2026",
        status: "live",
      },
    });
    expect(createEvt.statusCode).toBe(201);
    const { event, defaultChannel } = createEvt.json();

    const ch2Res = await app.inject({
      method: "POST",
      url: `/api/events/${event.id}/channels`,
      headers: admin.headers,
      payload: { slug: "track-cyber", name: "Track Cyber" },
    });
    expect(ch2Res.statusCode).toBe(201);
    const { channel: channel2 } = ch2Res.json();

    // PATCH branding rejects backslash relative URL
    const badPatch = await app.inject({
      method: "PATCH",
      url: `/api/events/${event.id}`,
      headers: admin.headers,
      payload: { branding: { coverUrl: "/\\evil.example/cover.png" } },
    });
    expect(badPatch.statusCode).toBe(400);
    expect(badPatch.json().code).toBe("EVENT_VALIDATION_ERROR");

    // Invalid moduleType returns 400 INVALID_INPUT (not 500)
    const invalidModule = await app.inject({
      method: "POST",
      url: `/api/events/${event.id}/bindings`,
      headers: admin.headers,
      payload: {
        channelId: defaultChannel.id,
        moduleType: "unknown-module",
        sessionCode: "ABC123",
        title: "Invalid",
        isPublic: true,
      },
    });
    expect(invalidModule.statusCode).toBe(400);
    expect(invalidModule.json().code).toBe("INVALID_INPUT");

    // All 5 modules reject non-existent session codes with 404 SESSION_NOT_FOUND
    for (const moduleType of [
      "live-presentations",
      "live-quiz",
      "word-cloud",
      "live-raffle",
      "mascot-racer",
    ] as const) {
      const missingRes = await app.inject({
        method: "POST",
        url: `/api/events/${event.id}/bindings`,
        headers: admin.headers,
        payload: {
          channelId: defaultChannel.id,
          moduleType,
          sessionCode: "MISSING99",
          title: `Missing ${moduleType}`,
          isPublic: true,
        },
      });
      expect(missingRes.statusCode).toBe(404);
      expect(missingRes.json().code).toBe("SESSION_NOT_FOUND");
    }

    // Create a real raffle session, bind as private -> cannot activate (409)
    const raffleRes = await app.inject({
      method: "POST",
      url: "/api/raffle/sessions",
      headers: admin.headers,
      payload: { title: "Raffle Privado" },
    });
    expect(raffleRes.statusCode).toBe(201);
    const raffle = raffleRes.json() as { code: string };

    const privateBind = await app.inject({
      method: "POST",
      url: `/api/events/${event.id}/bindings`,
      headers: admin.headers,
      payload: {
        channelId: defaultChannel.id,
        moduleType: "live-raffle",
        sessionCode: raffle.code,
        title: "Raffle Privado",
        isPublic: false,
      },
    });
    expect(privateBind.statusCode).toBe(201);

    const activatePrivate = await app.inject({
      method: "PUT",
      url: `/api/events/${event.id}/channels/${defaultChannel.id}/active`,
      headers: host.headers,
      payload: {
        bindingId: privateBind.json().binding.id,
        expectedRevision: 0,
      },
    });
    expect(activatePrivate.statusCode).toBe(409);

    // Bind a second public raffle to defaultChannel -> host CAN activate on defaultChannel,
    // but CANNOT activate it on channel2 (cross-channel IDOR -> 404)
    const publicRaffleRes = await app.inject({
      method: "POST",
      url: "/api/raffle/sessions",
      headers: admin.headers,
      payload: { title: "Raffle Público" },
    });
    expect(publicRaffleRes.statusCode).toBe(201);
    const publicRaffle = publicRaffleRes.json() as { code: string };

    const publicBind = await app.inject({
      method: "POST",
      url: `/api/events/${event.id}/bindings`,
      headers: admin.headers,
      payload: {
        channelId: defaultChannel.id,
        moduleType: "live-raffle",
        sessionCode: publicRaffle.code,
        title: "Raffle Público",
        isPublic: true,
      },
    });
    expect(publicBind.statusCode).toBe(201);
    const publicBindingId = publicBind.json().binding.id;

    const crossChannelIdor = await app.inject({
      method: "PUT",
      url: `/api/events/${event.id}/channels/${channel2.id}/active`,
      headers: host.headers,
      payload: { bindingId: publicBindingId, expectedRevision: 0 },
    });
    expect(crossChannelIdor.statusCode).toBe(404);

    const hostActivate = await app.inject({
      method: "PUT",
      url: `/api/events/${event.id}/channels/${defaultChannel.id}/active`,
      headers: host.headers,
      payload: { bindingId: publicBindingId, expectedRevision: 0 },
    });
    expect(hostActivate.statusCode).toBe(200);
    expect(hostActivate.json().channel.revision).toBe(1);

    // Public projection returns ETag and supports 304 Not Modified; mutating active activity invalidates cache
    const firstPublic = await app.inject({
      method: "GET",
      url: "/api/events/public/multi-track-2026",
    });
    expect(firstPublic.statusCode).toBe(200);
    const etag = firstPublic.headers.etag as string;
    expect(etag).toMatch(/^W\/"[a-f0-9]{16}"$/);

    const notModified = await app.inject({
      method: "GET",
      url: "/api/events/public/multi-track-2026",
      headers: { "if-none-match": etag },
    });
    expect(notModified.statusCode).toBe(304);

    // Deactivating invalidates cache immediately (new ETag, activeActivity null)
    const hostDeactivate = await app.inject({
      method: "PUT",
      url: `/api/events/${event.id}/channels/${defaultChannel.id}/active`,
      headers: host.headers,
      payload: { bindingId: null, expectedRevision: 1 },
    });
    expect(hostDeactivate.statusCode).toBe(200);

    const afterDeactivate = await app.inject({
      method: "GET",
      url: "/api/events/public/multi-track-2026",
      headers: { "if-none-match": etag },
    });
    expect(afterDeactivate.statusCode).toBe(200);
    expect(afterDeactivate.headers.etag).not.toBe(etag);
    expect(afterDeactivate.json().channels[0].activeActivity).toBeNull();
  });
});
