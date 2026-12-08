import fs from "node:fs";
import path from "node:path";
import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Settings Experience 2.1 visual evidence", () => {
  const api = buildServer();
  const evidenceDir = path.resolve("artifacts/settings-experience-v2.1/after");

  test.beforeAll(async () => {
    fs.mkdirSync(evidenceDir, { recursive: true });
    await api.ready();
  });

  test.afterAll(async () => {
    await api.close();
  });

  async function forwardApi(context: BrowserContext) {
    await context.route("**/api/**", async (route: Route) => {
      const request = route.request();
      const url = new URL(request.url());
      const response = await api.inject({
        method: request.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
        url: `${url.pathname}${url.search}`,
        headers: request.headers(),
        payload: request.postData() ?? undefined,
      });
      await route.fulfill({
        status: response.statusCode,
        headers: response.headers as Record<string, string>,
        body: response.rawPayload,
      });
    });
  }

  test("captures themes, accents, languages, hierarchy and responsive layouts", async ({
    browser,
  }) => {
    await api.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
    });
    const desktop = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await forwardApi(desktop);
    const page = await desktop.newPage();

    await page.goto("/settings/appearance");
    await expect(page.getByTestId("settings-appearance-panel")).toBeVisible();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-dark-appearance.png"),
      fullPage: true,
    });
    await page.getByTestId("theme-card-light").click();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-light-appearance.png"),
      fullPage: true,
    });

    await page.goto("/settings/workspace");
    await page.getByTestId("accent-color-7c3aed").click();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-accent-violet-preview.png"),
      fullPage: true,
    });

    await page.goto("/settings/language");
    await page.getByTestId("settings-language-trigger").click();
    await page.getByTestId("settings-language-en").click();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-english-language.png"),
      fullPage: true,
    });

    await page.goto("/settings/modules");
    await expect(page.getByTestId("module-manager-view")).toBeVisible();
    await page.getByRole("button", { name: "Expand all" }).click();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-modules-expanded.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Collapse all" }).click();
    await page.screenshot({
      path: path.join(evidenceDir, "desktop-1440-modules-collapsed.png"),
      fullPage: true,
    });
    await desktop.close();

    for (const viewport of [
      { width: 320, height: 720, label: "mobile-320" },
      { width: 390, height: 844, label: "mobile-390" },
      { width: 768, height: 1024, label: "tablet-768" },
      { width: 1366, height: 768, label: "notebook-1366" },
      { width: 2560, height: 1440, label: "wide-2560" },
    ]) {
      const context = await browser.newContext({ viewport });
      await forwardApi(context);
      const responsivePage = await context.newPage();
      await responsivePage.goto("/settings/modules");
      await expect(
        responsivePage.getByTestId("module-manager-view"),
      ).toBeVisible();
      await responsivePage.screenshot({
        path: path.join(evidenceDir, `${viewport.label}-modules.png`),
        fullPage: true,
      });
      await context.close();
    }
  });
});
