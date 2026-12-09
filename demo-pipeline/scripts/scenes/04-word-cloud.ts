import path from "node:path";
import type { Browser } from "@playwright/test";
import {
  DEMO_EVENT,
  DEMO_PARTICIPANTS,
  DEMO_WORD_CLOUD,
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

interface WordCloudActivity {
  id: string;
}

interface WordCloudSession {
  sessionId: string;
  joinCode: string;
  hostToken: string;
}

interface JoinedWcParticipant {
  participantId: string;
  participantToken?: string;
}

export async function recordWordCloudScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const wcData = DEMO_WORD_CLOUD[options.locale];

  // 1. Create, publish & launch Word Cloud session via real API
  const activity = await apiJson<WordCloudActivity>(
    options.apiUrl,
    "/api/word-clouds",
    {
      method: "POST",
      body: {
        title: wcData.title,
        createdBy: DEMO_EVENT.name,
        settings: {
          maxResponsesPerParticipant: 3,
          moderationMode: "auto",
        },
        questions: [
          {
            prompt: wcData.prompt,
          },
        ],
      },
    },
  );

  await apiJson(options.apiUrl, `/api/word-clouds/${activity.id}/publish`, {
    method: "POST",
    body: {},
  });

  const session = await apiJson<WordCloudSession>(
    options.apiUrl,
    `/api/word-clouds/${activity.id}/sessions`,
    { method: "POST", body: {} },
  );

  const { sessionId, joinCode, hostToken } = session;

  // Open collection immediately
  await apiJson(options.apiUrl, `/api/word-cloud-sessions/${sessionId}/open`, {
    method: "POST",
    hostToken,
    body: {},
  });

  // 2. Open Stage (1920x1080) and Mobile Participant (390x844)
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
    stagePage.goto(`/interactions/wc-stage/${joinCode}`, {
      waitUntil: "domcontentloaded",
    }),
    mobilePage.goto(`/interactions/wc/${joinCode}`, {
      waitUntil: "domcontentloaded",
    }),
  ]);

  await stagePage
    .getByText(joinCode, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 15000 });

  // Mobile participant joins and submits live words through the UI
  const joinBtn = mobilePage
    .locator("button[type='submit'], form button")
    .first();
  if (await joinBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    await joinBtn.click();
    await mobilePage.waitForTimeout(400);
  }

  // 3. Staggered real-time submissions from 20+ simulated participants
  const simParticipants: JoinedWcParticipant[] = [];
  for (const p of DEMO_PARTICIPANTS.slice(0, 20)) {
    const joined = await apiJson<JoinedWcParticipant>(
      options.apiUrl,
      `/api/public/word-cloud-sessions/${joinCode}/join`,
      { method: "POST", body: { displayName: p.name } },
    );
    simParticipants.push(joined);
  }

  // Submit first response from mobile UI
  const wordInput = mobilePage
    .locator("input[type='text'], input:not([type])")
    .first();
  if (await wordInput.isVisible({ timeout: 4000 }).catch(() => false)) {
    await wordInput.fill(wcData.responses[0]!);
    const submitBtn = mobilePage
      .locator("button[type='submit'], button")
      .filter({ hasText: /Send|Submit|Enviar/i })
      .first();
    if (await submitBtn.isVisible().catch(() => false)) {
      await submitBtn.click();
    }
  }

  // Stream simulated responses in bursts so the word cloud visibly evolves on stage
  for (let i = 1; i < wcData.responses.length; i++) {
    const sp = simParticipants[i % simParticipants.length]!;
    await apiJson(
      options.apiUrl,
      `/api/public/word-cloud-sessions/${sessionId}/responses`,
      {
        method: "POST",
        body: {
          participantId: sp.participantId,
          participantToken: sp.participantToken,
          text: wcData.responses[i],
        },
      },
    ).catch(() => {});
    if (i % 3 === 0) {
      await stagePage.waitForTimeout(320);
    }
  }

  await stagePage.waitForTimeout(1400);

  // Capture crisp screenshot of the Classic Word Cloud at peak density
  const screenshotPath = path.join(SCREENSHOTS_DIR, "word-cloud.png");
  await stagePage.screenshot({ path: screenshotPath, fullPage: false });

  // Switch visualization mode to Bubbles to showcase dynamic layouts
  await apiJson(
    options.apiUrl,
    `/api/word-cloud-sessions/${sessionId}/visualization`,
    {
      method: "PATCH",
      hostToken,
      body: { mode: "bubbles" },
    },
  ).catch(() => {});
  await stagePage.waitForTimeout(2200);

  // Switch back to Classic
  await apiJson(
    options.apiUrl,
    `/api/word-cloud-sessions/${sessionId}/visualization`,
    {
      method: "PATCH",
      hostToken,
      body: { mode: "classic" },
    },
  ).catch(() => {});
  await stagePage.waitForTimeout(1400);

  if (pageErrors.length > 0) {
    throw new Error(`Word Cloud scene errors: ${pageErrors.join(" | ")}`);
  }

  const [stageRec] = await Promise.all([
    finalizeRecording(stagePage, stageCtx, "word-cloud-stage.mp4", {
      trimStartSec: 0.5,
      maxDurationSec: 12.0,
    }),
    finalizeRecording(mobilePage, mobileCtx, "word-cloud-mobile.mp4", {
      trimStartSec: 0.5,
      maxDurationSec: 12.0,
    }),
  ]);

  return {
    module: "word-cloud",
    stageFile: "word-cloud-stage.mp4",
    mobileFile: "word-cloud-mobile.mp4",
    screenshotFile: "word-cloud.png",
    durationSec: stageRec.durationSec,
    recordedAt: new Date().toISOString(),
  };
}
