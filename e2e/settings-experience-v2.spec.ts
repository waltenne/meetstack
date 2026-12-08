import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Settings Experience 2.1 E2E & Responsive Verification", () => {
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

  test("Overview -> Search -> Appearance (Light/System/Density) -> Language -> Accessibility sync -> Infrastructure Sheet -> About", async ({
    browser,
  }) => {
    await api.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
    });
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await forwardApi(ctx);
    const page = await ctx.newPage();

    await page.goto("/settings");
    await expect(page.getByTestId("settings-workspace")).toBeVisible();
    await expect(page.getByTestId("settings-overview-panel")).toBeVisible();

    // 1. Contextual Search -> jump to Appearance theme
    await page.getByTestId("settings-search-input").fill("tema");
    await expect(page.getByTestId("settings-search-results")).toBeVisible();
    await page.getByTestId("search-result-user.theme").click();
    await expect(page.getByTestId("settings-appearance-panel")).toBeVisible();

    // 2. Switch Theme to Light & System, and Density to Compact
    await page.getByTestId("theme-card-light").click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.getByTestId("theme-card-system").click();
    await page.getByTestId("density-option-compact").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-density",
      "compact",
    );

    // 3. Language & Region immediate switch
    await page.getByTestId("settings-nav-language").click();
    await page.getByTestId("settings-language-trigger").click();
    await page.getByTestId("settings-language-en").click();
    await expect(page.getByTestId("lang-option-trigger")).toContainText("EN");
    await expect(page.getByTestId("settings-nav-appearance")).toContainText(
      "Appearance",
    );
    await page.getByTestId("lang-option-trigger").click();
    await page.getByTestId("lang-option-pt-BR").click();
    await expect(page.getByTestId("settings-language-trigger")).toContainText(
      "Português",
    );
    await expect(page.getByTestId("settings-nav-appearance")).toContainText(
      "Aparência",
    );

    // 4. Accessibility Reduced Motion syncs with Appearance
    await page.getByTestId("settings-nav-accessibility").click();
    await page.getByTestId("motion-option-reduced").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-motion",
      "reduced",
    );

    // 5. Infrastructure Center & Service Details Sheet
    await page.getByTestId("settings-nav-infrastructure").click();
    await expect(
      page.getByTestId("settings-infrastructure-panel"),
    ).toBeVisible();
    await page.getByTestId("infra-service-row-fastify").click();
    await expect(page.getByTestId("infra-service-sheet")).toBeVisible();
    await page.getByTestId("infra-service-sheet").getByLabel("Fechar").click();

    // 6. About & Audit
    await page.getByTestId("settings-nav-about").click();
    await expect(page.getByTestId("settings-about-panel")).toBeVisible();

    await ctx.close();
  });

  test("workspace accent previews semantic tokens, persists and survives theme changes", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await forwardApi(ctx);
    const page = await ctx.newPage();
    await page.goto("/settings/workspace");

    const primaryBefore = await page
      .locator("html")
      .evaluate((element) => element.style.getPropertyValue("--primary"));
    await page.getByTestId("accent-color-2563eb").click();
    const previewPrimary = await page
      .locator("html")
      .evaluate((element) => element.style.getPropertyValue("--primary"));
    expect(previewPrimary).not.toBe(primaryBefore);
    await page.getByTestId("workspace-save-btn").click();
    await expect(page.getByText(/salvas|saved/i)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("accent-color-2563eb")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByTestId("settings-nav-appearance").click();
    await page.getByTestId("theme-card-light").click();
    const lightPrimary = await page
      .locator("html")
      .evaluate((element) => element.style.getPropertyValue("--primary"));
    await page.getByTestId("theme-card-dark").click();
    const darkPrimary = await page
      .locator("html")
      .evaluate((element) => element.style.getPropertyValue("--primary"));
    expect(lightPrimary).not.toBe(darkPrimary);
    await ctx.close();
  });

  test("Responsive viewports (1366x768, 768x1024, 390x844) have zero horizontal overflow", async ({
    browser,
  }) => {
    const viewports = [
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: vp });
      await forwardApi(ctx);
      const page = await ctx.newPage();
      await page.goto("/settings/appearance");
      await expect(page.getByTestId("settings-appearance-panel")).toBeVisible();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasOverflow, `Overflow detected at ${vp.width}x${vp.height}`).toBe(
        false,
      );
      await ctx.close();
    }
  });
});
