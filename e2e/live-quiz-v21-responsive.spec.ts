import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Live Quiz 2.1 — Responsive & Visual Regression", () => {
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

  const viewports = [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "notebook-1366", width: 1366, height: 768 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "mobile-320", width: 320, height: 640 },
  ] as const;

  for (const vp of viewports) {
    test(`zero horizontal overflow across Dashboard and Builder at ${vp.name}`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      await forwardApi(ctx);
      const page = await ctx.newPage();

      await page.goto("/tools/live-interactions?tool=quiz");
      await expect(
        page.getByRole("heading", { name: "Quizzes" }),
      ).toBeVisible();

      const dashOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(dashOverflow).toBe(false);

      await page.screenshot({
        path: `artifacts/live-quiz-v2.1/${vp.name}-dashboard.png`,
      });

      // Open Create Modal -> Builder
      await page.getByRole("button", { name: /Novo quiz/i }).click();
      await page
        .getByPlaceholder(/DevOps & Kubernetes Challenge/i)
        .fill(`Quiz ${vp.name}`);
      await page.getByRole("button", { name: /Criar e editar/i }).click();
      await expect(page.getByLabel("Título do quiz")).toBeVisible();

      const builderOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(builderOverflow).toBe(false);

      await page.screenshot({
        path: `artifacts/live-quiz-v2.1/${vp.name}-builder.png`,
      });

      await ctx.close();
    });
  }
});
