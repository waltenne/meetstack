import path from "node:path";
import type { Browser } from "@playwright/test";
import {
  DEMO_MASCOT_RACER,
  DEMO_PARTICIPANTS,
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

interface RacerCreated {
  id: string;
}

interface RacerSession {
  code: string;
  hostToken: string;
}

interface RacerJoined {
  participant?: { id: string };
  participantId?: string;
  id?: string;
}

export async function recordMascotRacerScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const raceData = DEMO_MASCOT_RACER[options.locale];

  // 1. Create a real Mascot Racer race + fetch its operational session
  const race = await apiJson<RacerCreated>(
    options.apiUrl,
    "/api/mascot-racer/races",
    {
      method: "POST",
      body: {
        title: raceData.title,
        trackId: raceData.trackId,
        durationSeconds: 8,
        winnerCount: 1,
        customizationTimeoutSeconds: 15,
      },
    },
  );

  const session = await apiJson<RacerSession>(
    options.apiUrl,
    `/api/mascot-racer/races/${race.id}/session`,
    { method: "GET" },
  );
  const { code, hostToken } = session;

  // 2. Open Stage (/racer/stage/:code) and Mobile Participant (/racer/join/:code)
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
    stagePage.goto(`/racer/stage/${code}`, { waitUntil: "domcontentloaded" }),
    mobilePage.goto(`/racer/join/${code}`, { waitUntil: "domcontentloaded" }),
  ]);

  await stagePage
    .getByTestId("mascot-racer-stage")
    .waitFor({ state: "visible", timeout: 15000 });
  await mobilePage
    .getByTestId("mascot-racer-participant")
    .waitFor({ state: "visible", timeout: 15000 });

  // 3. Mobile participant ("Ana Costa") joins and selects Capybara + palette + Ready
  await mobilePage
    .getByTestId("racer-join-name")
    .fill(DEMO_PARTICIPANTS[0]!.name);
  await mobilePage.getByTestId("racer-join-submit").click();
  await mobilePage
    .getByTestId("racer-mascot-selector")
    .waitFor({ state: "visible", timeout: 10000 });

  // Visually select a couple mascots on mobile so the selection UI shines
  const frogBtn = mobilePage.getByTestId("selector-mascot-frog");
  if (await frogBtn.isVisible().catch(() => false)) {
    await frogBtn.click();
    await mobilePage.waitForTimeout(350);
  }
  const capyBtn = mobilePage.getByTestId("selector-mascot-capybara");
  if (await capyBtn.isVisible().catch(() => false)) {
    await capyBtn.click();
    await mobilePage.waitForTimeout(350);
  }
  const goldPalette = mobilePage.getByTestId("selector-palette-gold");
  if (await goldPalette.isVisible().catch(() => false)) {
    await goldPalette.click();
    await mobilePage.waitForTimeout(300);
  }

  // 4. Simultaneously join 7 other diverse mascots via real API and mark them ready
  for (const p of DEMO_PARTICIPANTS.slice(1, 8)) {
    const joined = await apiJson<RacerJoined>(
      options.apiUrl,
      `/api/mascot-racer/sessions/${code}/join`,
      { method: "POST", body: { name: p.name } },
    );
    const pid = joined.participant?.id ?? joined.participantId ?? joined.id;
    if (pid) {
      await apiJson(
        options.apiUrl,
        `/api/mascot-racer/sessions/${code}/participants/${pid}/selection`,
        {
          method: "POST",
          body: {
            mascotId: p.mascotSpecies,
            speciesId: p.mascotSpecies,
            paletteId: p.mascotPalette,
            ready: true,
          },
        },
      ).catch(() => {});
    }
    await stagePage.waitForTimeout(120);
  }

  // Mobile participant clicks Ready
  await mobilePage.getByTestId("racer-ready-btn").click();
  await mobilePage
    .getByTestId("racer-waiting-room")
    .waitFor({ state: "visible", timeout: 8000 });
  await stagePage.waitForTimeout(700);

  // 5. Close registration & Start Race!
  await apiJson(
    options.apiUrl,
    `/api/mascot-racer/sessions/${code}/registration`,
    {
      method: "POST",
      hostToken,
      body: { open: false },
    },
  );
  await stagePage.waitForTimeout(500);

  await apiJson(options.apiUrl, `/api/mascot-racer/sessions/${code}/start`, {
    method: "POST",
    hostToken,
    body: { skipCountdown: false },
  });

  // Wait for race canvas to become visible
  await stagePage
    .getByTestId("mascot-racer-canvas")
    .waitFor({ state: "visible", timeout: 10000 });

  // Wait until mid-race (after ~3s countdown + ~3s racing = peak overtakes!) to capture the action screenshot
  await stagePage.waitForTimeout(6000);
  const screenshotPath = path.join(SCREENSHOTS_DIR, "mascot-racer.png");
  await stagePage.screenshot({ path: screenshotPath, fullPage: false });

  // Wait for finish + winner celebration on stage
  try {
    await stagePage
      .getByTestId("mascot-racer-stage-winners")
      .waitFor({ state: "visible", timeout: 18000 });
  } catch {
    await apiJson(options.apiUrl, `/api/mascot-racer/sessions/${code}/reveal`, {
      method: "POST",
      hostToken,
      body: {},
    }).catch(() => {});
    await stagePage
      .getByTestId("mascot-racer-stage-winners")
      .waitFor({ state: "visible", timeout: 12000 })
      .catch(async () => {
        // If renderer stays on finish line banner, give extra celebration time without failing capture
        await stagePage.waitForTimeout(2500);
      });
  }
  await stagePage.waitForTimeout(2400);

  if (pageErrors.length > 0) {
    throw new Error(`Mascot Racer scene errors: ${pageErrors.join(" | ")}`);
  }

  const [stageRec] = await Promise.all([
    finalizeRecording(stagePage, stageCtx, "mascot-racer-stage.mp4", {
      trimStartSec: 1.0,
      maxDurationSec: 20.0,
    }),
    finalizeRecording(mobilePage, mobileCtx, "mascot-racer-mobile.mp4", {
      trimStartSec: 1.0,
      maxDurationSec: 20.0,
    }),
  ]);

  return {
    module: "mascot-racer",
    stageFile: "mascot-racer-stage.mp4",
    mobileFile: "mascot-racer-mobile.mp4",
    screenshotFile: "mascot-racer.png",
    durationSec: stageRec.durationSec,
    recordedAt: new Date().toISOString(),
  };
}
