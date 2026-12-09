import path from "node:path";
import type { Browser } from "@playwright/test";
import type { DemoLocale } from "../../config/demo-data.js";
import {
  createRecordedContext,
  DESKTOP_VIEWPORT,
  finalizeRecording,
  SCREENSHOTS_DIR,
  smoothMoveAndClick,
  type SceneManifestEntry,
} from "../capture-utils.js";

export async function recordDashboardScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const ctx = await createRecordedContext(browser, {
    baseURL: options.webUrl,
    locale: options.locale,
    viewport: DESKTOP_VIEWPORT,
    recordVideo: true,
    injectCursor: true,
  });

  const page = await ctx.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto("/", { waitUntil: "networkidle" });
  await page
    .locator("h1")
    .first()
    .waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(700);

  // Capture crisp high-res screenshot of the main Dashboard / Catalog
  const screenshotPath = path.join(SCREENSHOTS_DIR, "dashboard.png");
  await page.screenshot({ path: screenshotPath, fullPage: false });

  // Natural cursor tour across the Layer 1 Live Engagement modules in the sidebar & catalog
  const navTargets = [
    "sidebar-nav-live-presentations",
    "sidebar-nav-live-quiz",
    "sidebar-nav-word-cloud",
    "sidebar-nav-live-raffle",
    "sidebar-nav-mascot-racer",
  ];

  for (const testId of navTargets) {
    const item = page.getByTestId(testId);
    if (await item.isVisible().catch(() => false)) {
      const box = await item.boundingBox();
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
          steps: 18,
        });
        await page.waitForTimeout(480);
      }
    }
  }

  // Click into Live Presentations briefly, then back to Catalog to show instant navigation
  const presNav = page.getByTestId("sidebar-nav-live-presentations");
  if (await presNav.isVisible().catch(() => false)) {
    await smoothMoveAndClick(page, presNav, 250);
    await page.waitForTimeout(1400);
  }

  const catalogNav = page.getByTestId("sidebar-nav-catalog");
  if (await catalogNav.isVisible().catch(() => false)) {
    await smoothMoveAndClick(page, catalogNav, 250);
    await page.waitForTimeout(1200);
  }

  if (pageErrors.length > 0) {
    throw new Error(`Dashboard scene page errors: ${pageErrors.join(" | ")}`);
  }

  const { durationSec } = await finalizeRecording(
    page,
    ctx,
    "dashboard-desktop.mp4",
    {
      trimStartSec: 0.4,
      maxDurationSec: 7.0,
    },
  );

  return {
    module: "dashboard",
    desktopFile: "dashboard-desktop.mp4",
    screenshotFile: "dashboard.png",
    durationSec,
    recordedAt: new Date().toISOString(),
  };
}
