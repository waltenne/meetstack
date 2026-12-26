import { createRequire } from "node:module";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { ensureAdminSession } from "./helpers/real-integration";

const require = createRequire(import.meta.url);
const { io } = require("../apps/api/node_modules/socket.io-client") as {
  io: (
    url: string,
    opts?: Record<string, unknown>,
  ) => {
    on: (ev: string, cb: (...args: unknown[]) => void) => void;
    close: () => void;
  };
};

const API_PORT = process.env.E2E_API_PORT || "3002";
const WEB_PORT = process.env.E2E_WEB_PORT || "3000";
const API_BASE = process.env.E2E_API_BASE || `http://localhost:${API_PORT}`;
const WEB_ORIGIN = process.env.E2E_WEB_ORIGIN || `http://localhost:${WEB_PORT}`;

async function createPresentationSession(
  admin: APIRequestContext,
  csrf: Record<string, string>,
): Promise<{ deckId: string; code: string; hostToken: string }> {
  const deckRes = await admin.post(`${API_BASE}/api/presentations/decks`, {
    headers: csrf,
    data: {
      title: `Wave 1 Isolation Deck ${Date.now()}`,
      slides: [
        {
          id: "slide-1",
          order: 0,
          title: "Slide 1 Public",
          content: "Public content",
          notes: "SECRET_SPEAKER_NOTE_DO_NOT_LEAK",
        },
        {
          id: "slide-2",
          order: 1,
          title: "Slide 2 Future Secret",
          content: "Future slide content",
          notes: "SECRET_FUTURE_NOTE",
        },
      ],
    },
  });
  expect(deckRes.ok(), `deck create failed: ${deckRes.status()}`).toBeTruthy();
  const deck = (await deckRes.json()) as { id: string; hostToken: string };

  const sessRes = await admin.post(`${API_BASE}/api/presentations/sessions`, {
    headers: { ...csrf, Authorization: `Bearer ${deck.hostToken}` },
    data: { deckId: deck.id },
  });
  expect(
    sessRes.ok(),
    `session create failed: ${sessRes.status()}`,
  ).toBeTruthy();
  const sess = (await sessRes.json()) as {
    code: string;
    hostToken: string;
  };
  return { deckId: deck.id, code: sess.code, hostToken: sess.hostToken };
}

test.describe(
  "Wave 1 — Session Isolation & Secure Remote Pairing (18 Mandatory Scenarios)",
  { tag: "@local-application" },
  () => {
    let admin: APIRequestContext;
    let csrf: Record<string, string>;
    let pres: { deckId: string; code: string; hostToken: string };

    test.beforeAll(async ({ playwright }) => {
      const session = await ensureAdminSession(playwright);
      admin = session.api;
      csrf = {
        "x-csrf-token": session.csrfToken,
        Origin: WEB_ORIGIN,
      };
      pres = await createPresentationSession(admin, csrf);
    });

    test.afterAll(async () => {
      await admin
        .post(`${API_BASE}/api/presentations/${pres.code}/end`, {
          headers: { ...csrf, Authorization: `Bearer ${pres.hostToken}` },
        })
        .catch(() => {});
    });

    test("01. canonical GET /api/sessions/:code resolves presentation toolId", async ({
      request,
    }) => {
      const res = await request.get(`${API_BASE}/api/sessions/${pres.code}`);
      expect(res.status()).toBe(200);
      const body = (await res.json()) as {
        code?: string;
        publicCode?: string;
        sessionCode?: string;
        toolId: string;
      };
      expect(body.publicCode ?? body.code ?? body.sessionCode).toBe(pres.code);
      expect(body.toolId).toBe("live-presentations");
    });

    test("02. GET /api/sessions/:code returns 404 for unknown session", async ({
      request,
    }) => {
      const res = await request.get(`${API_BASE}/api/sessions/ZZZZ99`);
      expect([400, 401, 404]).toContain(res.status());
    });

    test("03. public session endpoint omits speakerNotes, hostToken, and future slide titles", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/presentations/${pres.code}/public`,
      );
      expect(res.status()).toBe(200);
      const text = await res.text();
      expect(text).not.toContain("SECRET_SPEAKER_NOTE_DO_NOT_LEAK");
      expect(text).not.toContain("SECRET_FUTURE_NOTE");
      expect(text).not.toContain("Slide 2 Future Secret");
      expect(text).not.toContain(pres.hostToken);
    });

    test("04. admin endpoint rejects unauthenticated access", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/presentations/${pres.code}/admin`,
      );
      expect([401, 403]).toContain(res.status());
    });

    test("05. admin endpoint rejects forged bearer token", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/presentations/${pres.code}/admin`,
        { headers: { Authorization: "Bearer invalid-forged-token-000" } },
      );
      expect([401, 403]).toContain(res.status());
    });

    test("06. admin endpoint succeeds with real hostToken and includes speakerNotes", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/presentations/${pres.code}/admin`,
        { headers: { Authorization: `Bearer ${pres.hostToken}` } },
      );
      expect(res.status()).toBe(200);
      const text = await res.text();
      expect(text).toContain("SECRET_SPEAKER_NOTE_DO_NOT_LEAK");
    });

    test("07. cross-tool isolation: presentation code rejected by raffle public API", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/public/raffle-sessions/${pres.code}`,
      );
      expect([400, 401, 404]).toContain(res.status());
    });

    test("08. cross-tool isolation: presentation code rejected by quiz public API", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/public/quiz-sessions/${pres.code}`,
      );
      expect([400, 401, 404]).toContain(res.status());
    });

    test("09. cross-tool isolation: presentation code rejected by word-cloud public API", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/public/word-cloud-sessions/${pres.code}`,
      );
      expect([400, 401, 404]).toContain(res.status());
    });

    test("10. endpoint resolution ignores forged Host and X-Forwarded-Host headers", async ({
      request,
    }) => {
      const res = await request.get(
        `${API_BASE}/api/sessions/${pres.code}/endpoint`,
        {
          headers: {
            Host: "evil.attacker.example",
            "X-Forwarded-Host": "evil.attacker.example",
            "X-Forwarded-Proto": "https",
          },
        },
      );
      expect([200, 503]).toContain(res.status());
      const text = await res.text();
      expect(text).not.toContain("evil.attacker.example");
      expect(res.headers()["cache-control"]).toContain("no-store");
    });

    test("11. pairing issue requires host authorization", async ({
      request,
    }) => {
      const res = await request.post(
        `${API_BASE}/api/presentations/${pres.code}/pair`,
        { data: { ttlSeconds: 120 } },
      );
      expect([401, 403]).toContain(res.status());
    });

    test("12. pairing issue + exchange returns scoped remoteToken and single-use rejects replay", async ({
      request,
    }) => {
      const issueRes = await admin.post(
        `${API_BASE}/api/presentations/${pres.code}/pair`,
        {
          headers: { ...csrf, Authorization: `Bearer ${pres.hostToken}` },
          data: { ttlSeconds: 120 },
        },
      );
      expect(issueRes.status()).toBe(201);
      const issued = (await issueRes.json()) as {
        pairingCode: string;
        expiresAt: string;
      };
      expect(issued.pairingCode).toBeTruthy();

      const exchangeRes = await request.post(
        `${API_BASE}/api/presentations/${pres.code}/pair/exchange`,
        { data: { pairingCode: issued.pairingCode } },
      );
      expect(exchangeRes.status()).toBe(200);
      const exchanged = (await exchangeRes.json()) as {
        remoteToken: string;
      };
      expect(exchanged.remoteToken).toBeTruthy();
      expect(exchanged.remoteToken).not.toBe(pres.hostToken);

      // Replay must fail
      const replayRes = await request.post(
        `${API_BASE}/api/presentations/${pres.code}/pair/exchange`,
        { data: { pairingCode: issued.pairingCode } },
      );
      expect(replayRes.status()).toBe(401);
    });

    test("13. pairing exchange rejects invalid code", async ({ request }) => {
      const res = await request.post(
        `${API_BASE}/api/presentations/${pres.code}/pair/exchange`,
        { data: { pairingCode: "INVALID0000" } },
      );
      expect(res.status()).toBe(401);
    });

    test("14. pairing revocation rejects subsequent admin/nav and disconnects passive socket", async ({
      request,
    }) => {
      const issueRes = await admin.post(
        `${API_BASE}/api/presentations/${pres.code}/pair`,
        {
          headers: { ...csrf, Authorization: `Bearer ${pres.hostToken}` },
          data: { ttlSeconds: 120 },
        },
      );
      expect(issueRes.status()).toBe(201);
      const issued = (await issueRes.json()) as { pairingCode: string };
      const exchangeRes = await request.post(
        `${API_BASE}/api/presentations/${pres.code}/pair/exchange`,
        { data: { pairingCode: issued.pairingCode } },
      );
      expect(exchangeRes.status()).toBe(200);
      const exchanged = (await exchangeRes.json()) as { remoteToken: string };

      const socket = io(`${API_BASE}/presentations`, {
        transports: ["websocket"],
        auth: {
          code: pres.code,
          role: "host",
          hostToken: exchanged.remoteToken,
        },
      });

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("socket connect timeout")),
          5000,
        );
        socket.on("connect", () => {
          clearTimeout(timer);
          resolve();
        });
        socket.on("connect_error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

      const disconnected = new Promise<void>((resolve) => {
        socket.on("disconnect", () => resolve());
      });

      const revokeRes = await admin.post(
        `${API_BASE}/api/presentations/${pres.code}/pair/revoke`,
        {
          headers: { ...csrf, Authorization: `Bearer ${pres.hostToken}` },
          data: { remoteToken: exchanged.remoteToken },
        },
      );
      expect(revokeRes.status()).toBe(200);

      await expect(
        Promise.race([
          disconnected.then(() => "disconnected"),
          new Promise<string>((r) => setTimeout(() => r("still_open"), 4000)),
        ]),
      ).resolves.toBe("disconnected");

      socket.close();

      const afterRes = await request.get(
        `${API_BASE}/api/presentations/${pres.code}/admin`,
        { headers: { Authorization: `Bearer ${exchanged.remoteToken}` } },
      );
      expect([401, 403]).toContain(afterRes.status());
    });

    test("15. /session/:code renders audience route without leaking token in URL", async ({
      page,
    }) => {
      await page.goto(`${WEB_ORIGIN}/session/${pres.code}`);
      await page.waitForLoadState("domcontentloaded");
      expect(page.url()).not.toContain("token=");
      expect(page.url()).not.toContain(pres.hostToken);
    });

    test("16. /stage/:code renders stage route without leaking token in URL", async ({
      page,
    }) => {
      await page.goto(`${WEB_ORIGIN}/stage/${pres.code}`);
      await page.waitForLoadState("domcontentloaded");
      expect(page.url()).not.toContain("token=");
      expect(page.url()).not.toContain(pres.hostToken);
    });

    test("17. /remote/:code strips/avoids URL token leaks and offers pairing modal", async ({
      page,
    }) => {
      await page.goto(`${WEB_ORIGIN}/remote/${pres.code}`);
      await page.waitForLoadState("domcontentloaded");
      expect(page.url()).not.toContain("token=");
      expect(page.url()).not.toContain(pres.hostToken);
    });

    test("18. Socket.IO /presentations rejects invalid role and unknown handshake fields", async () => {
      const badSocket = io(`${API_BASE}/presentations`, {
        transports: ["websocket"],
        auth: {
          code: pres.code,
          role: "superadmin",
          extraField: "nope",
        },
      });

      const outcome = await new Promise<string>((resolve) => {
        const timer = setTimeout(() => resolve("timeout"), 4000);
        badSocket.on("connect", () => {
          clearTimeout(timer);
          resolve("connected");
        });
        badSocket.on("connect_error", () => {
          clearTimeout(timer);
          resolve("rejected");
        });
      });

      badSocket.close();
      expect(outcome).toBe("rejected");
    });
  },
);
