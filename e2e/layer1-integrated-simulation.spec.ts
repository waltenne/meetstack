import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Layer 1 Integrated Event Simulation & Mascot Racer E2E", () => {
  const api = buildServer();

  test.beforeAll(async () => {
    await api.ready();
  });

  test.afterAll(async () => {
    await api.close();
  });

  async function forwardApi(context: BrowserContext) {
    await context.route("**/api/**", async (route: Route) => {
      const req = route.request();
      const url = new URL(req.url());
      const res = await api.inject({
        method: req.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
        url: `${url.pathname}${url.search}`,
        headers: req.headers(),
        payload: req.postData() ?? undefined,
      });
      await route.fulfill({
        status: res.statusCode,
        headers: res.headers as Record<string, string>,
        body: res.rawPayload,
      });
    });
  }

  test("Mascot Racer full flow: Dashboard -> Create -> Launch Session -> Stage & 2 Participants -> Race -> Reload recovery", async ({
    browser,
  }) => {
    const hostCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const stageCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const p1Ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const p2Ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });

    await Promise.all([
      forwardApi(hostCtx),
      forwardApi(stageCtx),
      forwardApi(p1Ctx),
      forwardApi(p2Ctx),
    ]);

    const hostPage = await hostCtx.newPage();
    await hostPage.goto("/tools/mascot-racer");
    await expect(hostPage.getByTestId("mascot-racer-dashboard")).toBeVisible();

    // Create a Capybara race (5s duration)
    await hostPage.getByTestId("racer-new-btn").click();
    await hostPage.getByTestId("racer-title-input").fill("Copa Capivara");
    await hostPage.getByTestId("racer-track-countryside").click();
    await hostPage.getByTestId("racer-save-btn").click();

    await expect(hostPage.getByText("Copa Capivara").first()).toBeVisible();

    // Launch session for the newly created race (first card)
    await hostPage.locator('[data-testid^="racer-launch-"]').first().click();
    await expect(
      hostPage.getByTestId("mascot-racer-control-room"),
    ).toBeVisible();

    // Extract session code
    const codeText = await hostPage
      .getByTestId("mascot-racer-control-room")
      .innerText();
    const codeMatch = codeText.match(/#([A-Z0-9]{6})/);
    expect(codeMatch?.[1]).toBeTruthy();
    const code = codeMatch![1]!;

    // Open Stage View
    const stagePage = await stageCtx.newPage();
    await stagePage.goto(`/racer/stage/${code}`);
    await expect(stagePage.getByTestId("mascot-racer-stage")).toBeVisible();
    await expect(stagePage.getByText(code).first()).toBeVisible();

    // 2 Mobile Participants join
    const p1Page = await p1Ctx.newPage();
    await p1Page.goto(`/racer/join/${code}`);
    await p1Page.getByTestId("racer-join-name").fill("Alice");
    await p1Page.getByTestId("racer-join-submit").click();
    await expect(p1Page.getByText("Alice")).toBeVisible();
    await p1Page.getByTestId("racer-ready-btn").click();
    await expect(p1Page.getByTestId("racer-waiting-room")).toBeVisible();

    const p2Page = await p2Ctx.newPage();
    await p2Page.goto(`/racer/join/${code}`);
    await p2Page.getByTestId("racer-join-name").fill("Bruno");
    await p2Page.getByTestId("racer-join-submit").click();
    await expect(p2Page.getByText("Bruno")).toBeVisible();
    await p2Page.getByTestId("racer-ready-btn").click();
    await expect(p2Page.getByTestId("racer-waiting-room")).toBeVisible();

    // Host closes registration & starts race
    await hostPage.getByTestId("racer-close-reg-btn").click();
    await expect(hostPage.getByTestId("racer-start-btn")).toBeEnabled({
      timeout: 5000,
    });
    await hostPage.getByTestId("racer-start-btn").click();

    // Stage renders Canvas 2D race
    await expect(stagePage.getByTestId("mascot-racer-canvas")).toBeVisible({
      timeout: 5000,
    });

    // Wait for race + deferred reveal to complete, then verify persistent winner on stage & reload
    await expect(
      stagePage.getByTestId("mascot-racer-stage-winners"),
    ).toBeVisible({ timeout: 22000 });

    await stagePage.reload();
    await expect(
      stagePage.getByTestId("mascot-racer-stage-winners"),
    ).toBeVisible();

    await Promise.all([
      hostCtx.close(),
      stageCtx.close(),
      p1Ctx.close(),
      p2Ctx.close(),
    ]);
  });
});
