import { test, expect, type Page } from "@playwright/test";
import { engagementFixture } from "./helpers/engagement.js";
import type { PresentationModuleSettings } from "../packages/contracts/dist/index.js";

const STORAGE_KEY = "meetstack_user_prefs";

/**
 * Keeps the persisted preferences at their defaults by preventing the mount
 * time hydration request from replacing local state with server values.
 */
async function keepLocalPreferences(page: Page): Promise<void> {
  await page.route("**/api/settings/preferences", (route) =>
    route.fulfill({ status: 503, body: "" }),
  );
}

test.describe(
  "Presentation beta import modes",
  { tag: "@mocked-functional" },
  () => {
    test.beforeEach(async ({ context }) => {
      await context.route("**/socket.io/**", (route) => route.abort());
    });
    const fixture = engagementFixture();
    test.beforeAll(() => fixture.start());
    test.afterAll(() => fixture.close());

    test("shows enabled Slidev even when personal beta imports are off", async ({
      context,
      page,
    }) => {
      await fixture.forward(context);
      await keepLocalPreferences(page);
      await page.goto("/tools/live-presentations");
      await fixture.login(page);
      await fixture.login(page);
      await page
        .getByRole("button", { name: "Nova apresentação" })
        .first()
        .click();

      await expect(
        page.getByRole("button", { name: /Enviar arquivo/i }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Colar link/i }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("dialog").getByRole("button", {
          name: "Slidev Beta",
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Slidev Beta", exact: true })
        .click();
      await expect(
        page.locator('input[type="file"][accept=".zip"]'),
      ).toHaveCount(1);
    });

    test("personal beta preference cannot override a disabled Slidev source", async ({
      context,
      page,
    }) => {
      await fixture.forward(context);
      // Persist the toggle optimistically so the next navigation keeps it even
      // when the backing API is unavailable in the preview server.
      await page.route("**/api/settings/preferences", async (route) => {
        const method = route.request().method();
        const patch =
          method === "PATCH"
            ? (route.request().postDataJSON() as Record<string, unknown>)
            : {};
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            defaultRoute: "catalog",
            sidebarBehavior: "adaptive",
            confirmDestructiveActions: true,
            theme: "dark",
            density: "comfortable",
            motion: "system",
            language: "pt-BR",
            timezone: "America/Sao_Paulo",
            dateFormat: "DD/MM/YYYY",
            timeFormat: "24h",
            highContrast: false,
            textScale: "md",
            soundEffects: true,
            presentationBetaImportModes: true,
            updatedAt: new Date().toISOString(),
            ...patch,
          }),
        });
      });

      await page.goto("/");
      await page.evaluate((key) => {
        const raw = window.localStorage.getItem(key);
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        window.localStorage.setItem(
          key,
          JSON.stringify({ ...parsed, presentationBetaImportModes: true }),
        );
      }, STORAGE_KEY);
      await expect
        .poll(() =>
          page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
        )
        .toContain('"presentationBetaImportModes":true');

      await page.goto("/tools/live-presentations");
      await fixture.login(page);
      const current = await fixture.request(
        context,
        "GET",
        "/api/admin/modules/presentations/settings",
      );
      expect(current.ok()).toBe(true);
      const { global } = await current.json<{
        global: {
          settings: PresentationModuleSettings;
          version: number;
        };
      }>();
      const updated = await fixture.request(
        context,
        "PUT",
        "/api/admin/modules/presentations/settings",
        {
          settings: {
            ...global.settings,
            sources: { ...global.settings.sources, slidev: { enabled: false } },
          },
          reason: "Disable Slidev for regression test",
          expectedVersion: global.version,
        },
      );
      expect(updated.ok()).toBe(true);
      const sourcesLoaded = page.waitForResponse(
        "**/api/presentations/sources",
      );
      await page
        .getByRole("button", { name: /Nova apresentação|New presentation/i })
        .first()
        .click();

      await expect(
        page.getByRole("button", { name: /Enviar arquivo|Upload file/i }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Colar link|Paste link/i }),
      ).toBeVisible();
      expect((await sourcesLoaded).ok()).toBe(true);
      await expect(
        page.getByRole("button", { name: "Slidev Beta", exact: true }),
      ).toHaveCount(0);

      const persisted = await page.evaluate(
        (key) => window.localStorage.getItem(key),
        STORAGE_KEY,
      );
      expect(persisted).toContain('"presentationBetaImportModes":true');
    });
  },
);
