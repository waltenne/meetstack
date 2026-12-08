import { test, expect, type Page } from "@playwright/test";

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

test.describe("Presentation beta import modes", () => {
  test("hides link and Slidev imports by default", async ({ page }) => {
    await keepLocalPreferences(page);

    await page.goto("/tools/live-presentations");
    await page
      .getByRole("button", { name: "Nova apresentação" })
      .first()
      .click();

    await expect(
      page.getByRole("button", { name: /Enviar arquivo/i }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Colar link/i })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: /^Slidev/i })).toHaveCount(0);
  });

  test("enabling the setting reveals link and Slidev imports", async ({
    page,
  }) => {
    await keepLocalPreferences(page);
    // Persist the toggle optimistically so the next navigation keeps it even
    // when the backing API is unavailable in the preview server.
    await page.route("**/api/settings/preferences", async (route) => {
      if (route.request().method() !== "PATCH") {
        await route.fulfill({ status: 503, body: "" });
        return;
      }
      const patch = route.request().postDataJSON() as Record<string, unknown>;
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
          presentationBetaImportModes: false,
          updatedAt: new Date().toISOString(),
          ...patch,
        }),
      });
    });

    await page.goto("/settings/general");
    const toggle = page.getByTestId("presentation-beta-imports-switch");
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();

    await page.goto("/tools/live-presentations");
    await page
      .getByRole("button", { name: "Nova apresentação" })
      .first()
      .click();

    await expect(
      page.getByRole("button", { name: /Enviar arquivo/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Colar link/i }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Slidev/i })).toBeVisible();

    const persisted = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      STORAGE_KEY,
    );
    expect(persisted).toContain('"presentationBetaImportModes":true');
  });
});
