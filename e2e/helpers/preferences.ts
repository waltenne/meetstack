import type { Page } from "@playwright/test";

const STORAGE_KEY = "meetstack_user_prefs";

/**
 * Seeds the persisted user preferences with beta presentation import modes
 * enabled. Link (Google Slides/Canva) and Slidev imports are behind this flag
 * and are hidden by default.
 *
 * The preferences provider hydrates from `/api/settings/preferences` on mount
 * and replaces local state when that request succeeds. The route is stubbed so
 * the seeded localStorage value always wins, independent of API availability.
 */
export async function enableBetaImportModes(page: Page): Promise<void> {
  await page.route("**/api/settings/preferences", (route) =>
    route.fulfill({ status: 503, body: "" }),
  );

  await page.addInitScript((key: string) => {
    const raw = window.localStorage.getItem(key);
    let current: Record<string, unknown> = {};
    if (raw) {
      try {
        current = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        current = {};
      }
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...current, presentationBetaImportModes: true }),
    );
  }, STORAGE_KEY);
}
