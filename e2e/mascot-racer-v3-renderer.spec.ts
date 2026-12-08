import { expect, test } from "@playwright/test";

test.describe("Mascot Racer 3.0 — Three.js Renderer & Canvas 2D Fallback", () => {
  test("renders Three.js 2.5D stage when WebGL is available and falls back to Canvas 2D when WebGL is unavailable", async ({
    browser,
  }) => {
    test.setTimeout(60000);

    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();

    const pageErrors: string[] = [];
    hostPage.on("pageerror", (err) => pageErrors.push(err.message));

    await hostPage.goto("/tools/mascot-racer");
    await expect(hostPage.getByTestId("mascot-racer-dashboard")).toBeVisible();

    await hostPage.getByTestId("racer-new-btn").click();
    await expect(hostPage.getByTestId("mascot-racer-editor")).toBeVisible();

    await hostPage
      .getByTestId("racer-title-input")
      .fill("E2E Mascot Racer 3.0 Renderer");
    await hostPage.getByTestId("racer-track-cyber-city").click();
    await hostPage.getByTestId("racer-save-btn").click();

    await expect(hostPage.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await hostPage.locator('[data-testid^="racer-launch-"]').first().click();

    await expect(
      hostPage.getByTestId("mascot-racer-control-room"),
    ).toBeVisible();

    const [stagePage] = await Promise.all([
      hostContext.waitForEvent("page"),
      hostPage.getByRole("button", { name: /Abrir Telão|Open Stage/i }).click(),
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
        return origGetContext.apply(this, [type, ...args] as never);
      };
    });

    const fallbackPage = await fallbackContext.newPage();
    fallbackPage.on("pageerror", (err) => pageErrors.push(err.message));

    await fallbackPage.goto(stageUrl);
    await expect(fallbackPage.getByTestId("mascot-racer-stage")).toBeVisible();
    await expect(
      fallbackPage.getByTestId("mascot-racer-fallback-2d"),
    ).toBeVisible();
    await expect(fallbackPage.getByTestId("mascot-racer-canvas")).toBeVisible();

    expect(pageErrors).toEqual([]);

    await fallbackContext.close();
    await hostContext.close();
  });
});
