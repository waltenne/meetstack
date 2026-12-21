import { test, expect } from "@playwright/test";
import { ensureAdminSession } from "./helpers/real-integration";

test.describe(
  "Phase 1B.1 — Security Hardening E2E (Isolated Ports)",
  { tag: "@local-application" },
  () => {
    test("verifies health endpoints, security headers, metrics protection, and public audience session without future slides", async ({
      page,
      request,
      playwright,
    }) => {
      const apiPort = process.env.E2E_API_PORT || "3101";
      const apiBase = `http://localhost:${apiPort}`;
      const webPort =
        process.env.E2E_WEB_PORT ||
        (process.env.E2E_EXTERNAL_SERVERS === "1" ? "3100" : "5174");
      const webOrigin = `http://localhost:${webPort}`;

      // F-012 & F-013: health endpoints & security headers
      const liveRes = await request.get(`${apiBase}/health/live`);
      expect(liveRes.status()).toBe(200);
      expect(liveRes.headers()["x-frame-options"]).toBe("SAMEORIGIN");
      expect(liveRes.headers()["x-content-type-options"]).toBe("nosniff");
      expect(liveRes.headers()["content-security-policy"]).toContain(
        "default-src 'self'",
      );

      const readyRes = await request.get(`${apiBase}/health/ready`);
      expect(readyRes.status()).toBe(200);

      // Create deck + session via API
      let admin: Awaited<ReturnType<typeof playwright.request.newContext>>;
      let csrf: { "x-csrf-token": string; Origin: string };
      if (process.env.E2E_EXTERNAL_SERVERS === "1") {
        const session = await ensureAdminSession(playwright);
        admin = session.api;
        csrf = {
          "x-csrf-token": session.csrfToken,
          Origin: webOrigin,
        };
      } else {
        admin = await playwright.request.newContext({ baseURL: apiBase });
        const credentials = {
          name: "R1 Admin",
          email: "r1-admin@example.test",
          password: "R1-Admin-password-2026!",
          bootstrapToken: "r1-bootstrap-token",
        };
        const bootstrap = await admin.post("/api/auth/bootstrap", {
          headers: { Origin: webOrigin },
          data: {
            ...credentials,
          },
        });
        expect([201, 409]).toContain(bootstrap.status());
        const auth =
          bootstrap.status() === 201
            ? await bootstrap.json()
            : await (
                await admin.post("/api/auth/login", {
                  headers: { Origin: webOrigin },
                  data: {
                    email: credentials.email,
                    password: credentials.password,
                  },
                })
              ).json();
        csrf = {
          "x-csrf-token": auth.csrfToken,
          Origin: webOrigin,
        };
      }
      const deckRes = await admin.post("/api/presentations/decks", {
        headers: csrf,
        data: {
          title: "E2E Hardening Talk",
          slides: [
            {
              id: "e2e-s0",
              order: 0,
              title: "Public Slide Zero",
              content: "Visible now",
              notes: "TOP SECRET SPEAKER NOTE 0",
            },
            {
              id: "e2e-s1",
              order: 1,
              title: "Hidden Future Slide One",
              content: "Future spoiler content",
              notes: "TOP SECRET SPEAKER NOTE 1",
            },
          ],
        },
      });
      expect(deckRes.status()).toBe(201);
      const deck = (await deckRes.json()) as { id: string; hostToken: string };

      const sessionRes = await admin.post(
        `${apiBase}/api/presentations/sessions`,
        {
          data: { deckId: deck.id },
          headers: { ...csrf, Authorization: `Bearer ${deck.hostToken}` },
        },
      );
      expect(sessionRes.status()).toBe(201);
      const session = (await sessionRes.json()) as {
        code: string;
        hostToken: string;
      };

      const pollToggle = await admin.post(
        `${apiBase}/api/presentations/${session.code}/poll/toggle`,
        {
          headers: { ...csrf, Authorization: `Bearer ${session.hostToken}` },
          data: { open: true },
        },
      );
      expect(pollToggle.status()).toBe(200);

      // F-016: /metrics blocked anonymously, allowed with hostToken
      await admin.dispose();
      const anonMetrics = await request.get(
        `${apiBase}/api/presentations/${session.code}/metrics`,
      );
      expect(anonMetrics.status()).toBe(401);

      const hostMetrics = await request.get(
        `${apiBase}/api/presentations/${session.code}/metrics`,
        { headers: { Authorization: `Bearer ${session.hostToken}` } },
      );
      expect(hostMetrics.status()).toBe(200);

      // F-007: public deck API hides future slides; stage deck with hostToken gets full deck
      const pubDeckRes = await request.get(
        `${apiBase}/api/presentations/${session.code}/deck`,
      );
      expect(pubDeckRes.status()).toBe(200);
      const pubDeck = (await pubDeckRes.json()) as {
        slides: Array<{ title: string; notes?: string }>;
      };
      expect(pubDeck.slides).toHaveLength(1);
      expect(pubDeck.slides[0].title).toBe("Public Slide Zero");
      expect(pubDeck.slides[0].notes).toBeUndefined();

      const stageDeckRes = await request.get(
        `${apiBase}/api/presentations/${session.code}/stage-deck`,
        { headers: { Authorization: `Bearer ${session.hostToken}` } },
      );
      expect(stageDeckRes.status()).toBe(200);
      const stageDeck = (await stageDeckRes.json()) as {
        slides: Array<{ title: string; notes?: string }>;
      };
      expect(stageDeck.slides).toHaveLength(2);

      // Public participation UI without login (/session/:code)
      await page.goto(`/session/${session.code}`);
      await expect(page.locator("body")).toContainText("E2E Hardening Talk", {
        timeout: 15000,
      });
      await expect(page.locator("body")).toContainText("Visible now", {
        timeout: 15000,
      });
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toContain("Hidden Future Slide One");
      expect(bodyText).not.toContain("Future spoiler content");
      expect(bodyText).not.toContain("TOP SECRET SPEAKER NOTE");

      // Poll votes only count with a voter id the API issued to the audience
      const pollUrl = `${apiBase}/api/presentations/${session.code}/poll`;
      const forged = await request.post(`${pollUrl}/vote`, {
        data: { choice: "up", cid: "aud_forged" },
      });
      expect(forged.status()).toBe(403);
      await page.getByRole("button", { name: /Sim \(0\)/ }).click();
      await expect(
        page.getByRole("button", { name: /Sim \(1\)/ }),
      ).toBeVisible();
      const publicPoll = async () =>
        (
          (await (
            await request.get(
              `${apiBase}/api/presentations/${session.code}/public`,
            )
          ).json()) as { poll: { up: number; down: number } }
        ).poll;
      expect(await publicPoll()).toMatchObject({ up: 1, down: 0 });
      await page.reload();
      await page.getByRole("button", { name: /Não \(0\)/ }).click();
      await expect.poll(publicPoll).toMatchObject({ up: 0, down: 1 });
    });

    test("renders home catalog cleanly without login wall and supports navigation", async ({
      page,
    }) => {
      await page.goto("/");
      await expect(page.locator("body")).toBeVisible();
      await expect(page.getByTestId("workspace-discovery")).toBeVisible({
        timeout: 15000,
      });
      await expect(
        page
          .getByRole("button")
          .filter({ hasText: /Apresenta|Presentation|Quiz|Raffle/i })
          .first(),
      ).toBeVisible();
    });
  },
);
