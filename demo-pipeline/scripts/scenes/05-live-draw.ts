import path from "node:path";
import type { Browser } from "@playwright/test";
import {
  DEMO_PARTICIPANTS,
  DEMO_RAFFLE,
  type DemoLocale,
} from "../../config/demo-data.js";
import {
  apiJson,
  createRecordedContext,
  DESKTOP_VIEWPORT,
  finalizeRecording,
  MOBILE_VIEWPORT,
  SCREENSHOTS_DIR,
  type SceneManifestEntry,
} from "../capture-utils.js";

interface RaffleSessionCreated {
  id: string;
  code: string;
  hostToken: string;
}

export async function recordLiveDrawScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const raffleData = DEMO_RAFFLE[options.locale];

  // 1. Create a real Live Draw / Raffle session via backend API
  const session = await apiJson<RaffleSessionCreated>(
    options.apiUrl,
    "/api/raffle/sessions",
    {
      method: "POST",
      body: {
        title: raffleData.title,
        maxWinnersPerDraw: 1,
        allowRepeatWinners: false,
      },
    },
  );
  const { code, hostToken } = session;

  // 2. Open Stage (/stage/:code) and Mobile Participant (/session/:code)
  const [stageCtx, mobileCtx] = await Promise.all([
    createRecordedContext(browser, {
      baseURL: options.webUrl,
      locale: options.locale,
      viewport: DESKTOP_VIEWPORT,
      recordVideo: true,
    }),
    createRecordedContext(browser, {
      baseURL: options.webUrl,
      locale: options.locale,
      viewport: MOBILE_VIEWPORT,
      isMobile: true,
      recordVideo: true,
    }),
  ]);

  const [stagePage, mobilePage] = await Promise.all([
    stageCtx.newPage(),
    mobileCtx.newPage(),
  ]);

  const pageErrors: string[] = [];
  stagePage.on("pageerror", (e) => pageErrors.push(`stage: ${e.message}`));
  mobilePage.on("pageerror", (e) => pageErrors.push(`mobile: ${e.message}`));

  await Promise.all([
    stagePage.goto(`/stage/${code}`, { waitUntil: "domcontentloaded" }),
    mobilePage.goto(`/session/${code}`, { waitUntil: "domcontentloaded" }),
  ]);

  await stagePage
    .getByText(code, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 15000 });

  // Mobile participant ("Ana Costa") enters via real UI
  const nameInput = mobilePage
    .locator("input[placeholder*='Ana'], input[type='text']")
    .last();
  if (await nameInput.isVisible({ timeout: 5000 }).catch(() => false)) {
    await nameInput.fill(DEMO_PARTICIPANTS[0]!.name);
    const submitBtn = mobilePage
      .locator("button[type='submit'], form button")
      .first();
    if (await submitBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await submitBtn.click();
    } else {
      await nameInput.press("Enter");
    }
  }

  // 3. Register 20 fictional participants via real API so the live wall populates
  for (let i = 1; i <= 20; i++) {
    const p = DEMO_PARTICIPANTS[i]!;
    await apiJson(options.apiUrl, `/api/raffle/${code}/participants`, {
      method: "POST",
      body: { name: p.name },
    }).catch(() => {});
    if (i % 5 === 0) {
      await stagePage.waitForTimeout(260);
    }
  }
  await stagePage.waitForTimeout(1000);

  // 4. Execute CSPRNG Draw (5-second countdown + roulette + animated winner reveal & confetti)
  await apiJson(options.apiUrl, `/api/raffle/${code}/draw`, {
    method: "POST",
    hostToken,
    body: { roundNumber: 1, count: 1 },
  });

  // Wait through the 5s suspense countdown + reveal animation
  await stagePage.waitForTimeout(6400);

  // Capture crisp screenshot on the animated winner reveal
  const screenshotPath = path.join(SCREENSHOTS_DIR, "live-draw.png");
  await stagePage.screenshot({ path: screenshotPath, fullPage: false });

  await stagePage.waitForTimeout(1800);

  if (pageErrors.length > 0) {
    throw new Error(`Live Draw scene errors: ${pageErrors.join(" | ")}`);
  }

  const [stageRec] = await Promise.all([
    finalizeRecording(stagePage, stageCtx, "live-draw-stage.mp4", {
      trimStartSec: 0.6,
      maxDurationSec: 11.0,
    }),
    finalizeRecording(mobilePage, mobileCtx, "live-draw-mobile.mp4", {
      trimStartSec: 0.6,
      maxDurationSec: 11.0,
    }),
  ]);

  return {
    module: "live-draw",
    stageFile: "live-draw-stage.mp4",
    mobileFile: "live-draw-mobile.mp4",
    screenshotFile: "live-draw.png",
    durationSec: stageRec.durationSec,
    recordedAt: new Date().toISOString(),
  };
}
