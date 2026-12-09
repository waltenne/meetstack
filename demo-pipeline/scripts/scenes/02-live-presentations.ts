import path from "node:path";
import type { Browser } from "@playwright/test";
import {
  DEMO_EVENT,
  DEMO_PRESENTATION,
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

interface CreateDeckResponse {
  id: string;
  hostToken: string;
}

interface CreateSessionResponse {
  id: string;
  code: string;
  hostToken: string;
}

interface QaQuestionResponse {
  id?: string;
  question?: { id: string };
}

export async function recordLivePresentationsScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const presData = DEMO_PRESENTATION[options.locale];

  // 1. Seed a real native presentation deck via the backend contract
  const deck = await apiJson<CreateDeckResponse>(
    options.apiUrl,
    "/api/presentations/decks",
    {
      method: "POST",
      body: {
        title: presData.title,
        description: presData.subtitle,
        author: DEMO_EVENT.name,
        source: "pdf",
        offlineReady: true,
        targetDurationMinutes: 20,
        slides: presData.slides.map((s, idx) => ({
          id: `demo-slide-${idx + 1}`,
          order: idx,
          title: s.title,
          content: s.body,
          notes: s.speakerNotes,
          visualType: "markdown",
          kind:
            idx === 0
              ? "title"
              : idx === presData.slides.length - 1
                ? "final"
                : "content",
          showChrome: true,
          showAudienceQr: idx === 0,
        })),
        links: [
          {
            id: "demo-link-github",
            title: presData.sharedLink.title,
            url: presData.sharedLink.url,
            released: false,
          },
        ],
      },
    },
  );

  // 2. Start a live presentation session
  const session = await apiJson<CreateSessionResponse>(
    options.apiUrl,
    "/api/presentations/sessions",
    {
      method: "POST",
      hostToken: deck.hostToken,
      body: { deckId: deck.id },
    },
  );
  const { code, hostToken } = session;

  // 3. Open Stage (1920x1080) and Mobile Audience (390x844) simultaneously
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

  // Wait for stage slide content to render
  await stagePage
    .getByText(presData.slides[0]!.title, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 15000 });
  await stagePage.waitForTimeout(1400);

  // 4. Advance to Slide 2 (Local-First) + burst of real-time audience reactions
  await apiJson(options.apiUrl, `/api/presentations/${code}/nav`, {
    method: "POST",
    hostToken,
    body: { slideIndex: 1 },
  });
  await stagePage
    .getByText(presData.slides[1]!.title, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 10000 });

  const reactions = ["👏", "🔥", "❤️", "🚀", "💡", "🎉", "🔥", "👏"] as const;
  for (const emoji of reactions) {
    await apiJson(options.apiUrl, `/api/presentations/${code}/reactions`, {
      method: "POST",
      body: { emoji },
    }).catch(() => {});
    await stagePage.waitForTimeout(180);
  }
  await stagePage.waitForTimeout(1000);

  // 5. Advance to Slide 3 (Real-time interaction), open Q&A, submit & publish questions
  await apiJson(options.apiUrl, `/api/presentations/${code}/nav`, {
    method: "POST",
    hostToken,
    body: { slideIndex: 2 },
  });
  await stagePage
    .getByText(presData.slides[2]!.title, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 10000 });

  // Open Q&A and accept submissions
  await apiJson(options.apiUrl, `/api/presentations/${code}/qa/open`, {
    method: "POST",
    hostToken,
    body: {},
  }).catch(() => {});

  let highlightedQuestionId: string | undefined;
  for (const q of presData.qaQuestions) {
    const createdQ = await apiJson<QaQuestionResponse>(
      options.apiUrl,
      `/api/presentations/${code}/qa/questions`,
      {
        method: "POST",
        body: { text: q.text, authorName: q.author },
      },
    ).catch(() => ({}) as QaQuestionResponse);

    const qId = createdQ.question?.id ?? createdQ.id;
    if (qId) {
      await apiJson(
        options.apiUrl,
        `/api/presentations/${code}/qa/questions/${qId}/publish`,
        { method: "POST", hostToken, body: {} },
      ).catch(() => {});
      if (!highlightedQuestionId) highlightedQuestionId = qId;
    }
    await stagePage.waitForTimeout(260);
  }

  // Release shared link to mobile audience
  await apiJson(options.apiUrl, `/api/presentations/${code}/links`, {
    method: "POST",
    hostToken,
    body: {
      linkId: "demo-link-github",
      released: true,
    },
  }).catch(() => {});

  // Click a reaction button on the mobile audience screen
  const mobileReactionBtn = mobilePage
    .locator("button")
    .filter({ hasText: /👏|🔥|❤️|🚀/ })
    .first();
  if (await mobileReactionBtn.isVisible().catch(() => false)) {
    await mobileReactionBtn.click();
    await stagePage.waitForTimeout(220);
    await mobileReactionBtn.click();
  }

  // Capture crisp screenshot of Live Presentations Stage
  const screenshotPath = path.join(SCREENSHOTS_DIR, "live-presentations.png");
  await stagePage.screenshot({ path: screenshotPath, fullPage: false });

  // Highlight a Q&A question on stage if supported
  if (highlightedQuestionId) {
    await apiJson(
      options.apiUrl,
      `/api/presentations/${code}/qa/questions/${highlightedQuestionId}/highlight`,
      { method: "POST", hostToken, body: {} },
    ).catch(() => {});
    await stagePage.waitForTimeout(2000);
  }

  // 6. Advance to Slide 4 (Final)
  await apiJson(options.apiUrl, `/api/presentations/${code}/nav`, {
    method: "POST",
    hostToken,
    body: { slideIndex: 3 },
  });
  await stagePage.waitForTimeout(1600);

  if (pageErrors.length > 0) {
    throw new Error(
      `Live Presentations scene errors: ${pageErrors.join(" | ")}`,
    );
  }

  const [stageRec] = await Promise.all([
    finalizeRecording(stagePage, stageCtx, "live-presentations-stage.mp4", {
      trimStartSec: 0.5,
      maxDurationSec: 15.0,
    }),
    finalizeRecording(mobilePage, mobileCtx, "live-presentations-mobile.mp4", {
      trimStartSec: 0.5,
      maxDurationSec: 15.0,
    }),
  ]);

  return {
    module: "live-presentations",
    stageFile: "live-presentations-stage.mp4",
    mobileFile: "live-presentations-mobile.mp4",
    screenshotFile: "live-presentations.png",
    durationSec: stageRec.durationSec,
    recordedAt: new Date().toISOString(),
  };
}
