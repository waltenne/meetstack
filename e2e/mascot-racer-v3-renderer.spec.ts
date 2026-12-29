import { expect, test } from "@playwright/test";
import { ensureAdminSession } from "./helpers/real-integration";

test.describe(
  "Mascot Racer 3.0 — Three.js Renderer & Canvas 2D Fallback",
  { tag: "@local-application" },
  () => {
    test("renders Three.js 2.5D stage when WebGL is available and falls back to Canvas 2D when WebGL is unavailable", async ({
      browser,
      playwright,
    }) => {
      test.setTimeout(60000);

      const apiBase = `http://localhost:${process.env.E2E_API_PORT || 3101}`;
      let storageState: Awaited<
        ReturnType<typeof ensureAdminSession>
      >["storageState"];
      if (process.env.E2E_EXTERNAL_SERVERS === "1") {
        const admin = await ensureAdminSession(playwright);
        storageState = admin.storageState;
        await admin.api.dispose();
      } else {
        const authApi = await playwright.request.newContext({
          baseURL: apiBase,
        });
        const credentials = {
          name: "R2 E2E Admin",
          email: "r1-admin@example.test",
          password: "R1-Admin-password-2026!",
          bootstrapToken:
            process.env.MEETSTACK_BOOTSTRAP_TOKEN || "r1-bootstrap-token",
        };
        const bootstrap = await authApi.post("/api/auth/bootstrap", {
          data: credentials,
        });
        expect([201, 409]).toContain(bootstrap.status());
        const login = await authApi.post("/api/auth/login", {
          data: { email: credentials.email, password: credentials.password },
        });
        expect(login.status()).toBe(200);
        storageState = await authApi.storageState();
        await authApi.dispose();
      }

      const hostContext = await browser.newContext({ storageState });
      const hostPage = await hostContext.newPage();

      const pageErrors: string[] = [];
      hostPage.on("pageerror", (err) => pageErrors.push(err.message));

      await hostPage.goto("/tools/mascot-racer");
      await expect(
        hostPage.getByTestId("mascot-racer-dashboard"),
      ).toBeVisible();

      await hostPage.getByTestId("racer-new-btn").click();
      await expect(hostPage.getByTestId("mascot-racer-editor")).toBeVisible();

      await hostPage
        .getByTestId("racer-title-input")
        .fill("E2E Mascot Racer 3.0 Renderer");
      await hostPage.getByTestId("racer-track-cyber-city").click();
      await hostPage.getByTestId("racer-save-btn").click();

      await expect(
        hostPage.getByTestId("mascot-racer-dashboard"),
      ).toBeVisible();
      await hostPage.locator('[data-testid^="racer-launch-"]').first().click();

      await expect(
        hostPage.getByTestId("mascot-racer-control-room"),
      ).toBeVisible();

      const [stagePage] = await Promise.all([
        hostContext.waitForEvent("page"),
        hostPage
          .getByRole("button", { name: /Abrir Telão|Open Stage/i })
          .click(),
      ]);
      await stagePage.waitForLoadState("domcontentloaded");
      stagePage.on("pageerror", (err) => pageErrors.push(err.message));

      await expect(stagePage.getByTestId("mascot-racer-stage")).toBeVisible();

      const stageUrl = stagePage.url();
      const sessionCode = stageUrl.split("/").pop() ?? "";
      expect(sessionCode.length).toBeGreaterThan(0);

      // Join a participant via the mobile participant UI, confirm ready, and close registration
      const participantContext = await browser.newContext();
      const participantPage = await participantContext.newPage();
      await participantPage.goto(`/racer/join/${sessionCode}`);
      await expect(
        participantPage.getByTestId("mascot-racer-participant"),
      ).toBeVisible();
      await participantPage.getByTestId("racer-join-name").fill("Runner Alpha");
      await participantPage.getByTestId("racer-join-submit").click();
      await expect(
        participantPage.getByTestId("racer-mascot-selector"),
      ).toBeVisible();
      await participantPage.getByTestId("racer-ready-btn").click();
      await expect(
        participantPage.getByTestId("racer-waiting-room"),
      ).toBeVisible();

      await hostPage.getByTestId("racer-close-reg-btn").click();
      await expect(hostPage.getByTestId("racer-start-btn")).toBeEnabled();
      await hostPage.getByTestId("racer-start-btn").click();
      await participantContext.close();

      await expect(stagePage.getByTestId("mascot-racer-canvas")).toBeVisible({
        timeout: 10000,
      });
      const threeOrFallback = stagePage
        .getByTestId("mascot-racer-three-canvas")
        .or(stagePage.getByTestId("mascot-racer-fallback-2d"));
      await expect(threeOrFallback).toBeVisible();

      // Second context with WebGL disabled to verify automatic Canvas 2D fallback
      const fallbackContext = await browser.newContext();
      await fallbackContext.addInitScript(() => {
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          type: string,
          ...args: unknown[]
        ) {
          if (
            type === "webgl" ||
            type === "webgl2" ||
            type === "experimental-webgl"
          ) {
            return null;
          }
          return (
            origGetContext as (...a: unknown[]) => RenderingContext | null
          ).apply(this, [type, ...args]);
        } as typeof origGetContext;
      });

      const fallbackPage = await fallbackContext.newPage();
      fallbackPage.on("pageerror", (err) => pageErrors.push(err.message));

      await fallbackPage.goto(stageUrl);
      await expect(
        fallbackPage.getByTestId("mascot-racer-stage"),
      ).toBeVisible();
      await expect(
        fallbackPage.getByTestId("mascot-racer-fallback-2d"),
      ).toBeVisible();
      await expect(
        fallbackPage.getByTestId("mascot-racer-canvas"),
      ).toBeVisible();

      expect(pageErrors).toEqual([]);

      await fallbackContext.close();
      await hostContext.close();
    });
  },
);
