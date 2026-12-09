import path from "node:path";
import type { Browser } from "@playwright/test";
import {
  DEMO_EVENT,
  DEMO_PARTICIPANTS,
  DEMO_QUIZ,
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

interface QuizCreated {
  id: string;
  questions: Array<{
    id: string;
    options?: Array<{ id: string; text: string; isCorrect?: boolean }>;
  }>;
}

interface QuizSessionCreated {
  sessionId: string;
  joinCode: string;
  hostToken: string;
}

interface JoinedParticipant {
  participantId: string;
  participantToken?: string;
}

export async function recordLiveQuizScene(
  browser: Browser,
  options: { webUrl: string; apiUrl: string; locale: DemoLocale },
): Promise<SceneManifestEntry> {
  const quizData = DEMO_QUIZ[options.locale];

  // 1. Create Quiz with 2 real tech questions via backend API
  const quiz = await apiJson<QuizCreated>(options.apiUrl, "/api/quizzes", {
    method: "POST",
    body: {
      title: quizData.title,
      description: quizData.description,
      createdBy: DEMO_EVENT.name,
      settings: {
        showLeaderboardAfterEachQuestion: true,
        podiumTheme: "awards",
      },
      questions: quizData.questions.map((q, idx) => ({
        id: `demo-q-${idx + 1}`,
        type: "multiple_choice",
        title: q.prompt,
        position: idx,
        timeLimitSeconds: q.timeLimitSeconds,
        points: 1000,
        options: q.options.map((opt, optIdx) => ({
          id: `demo-q-${idx + 1}-opt-${optIdx + 1}`,
          content: opt.text,
          position: optIdx,
          isCorrect: opt.isCorrect,
        })),
      })),
    },
  });

  await apiJson(options.apiUrl, `/api/quizzes/${quiz.id}/publish`, {
    method: "POST",
    body: {},
  });

  const session = await apiJson<QuizSessionCreated>(
    options.apiUrl,
    `/api/quizzes/${quiz.id}/sessions`,
    { method: "POST", body: {} },
  );

  const { sessionId, joinCode, hostToken } = session;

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
    stagePage.goto(`/quiz/stage/${joinCode}`, {
      waitUntil: "domcontentloaded",
    }),
    mobilePage.goto(`/quiz/join/${joinCode}`, {
      waitUntil: "domcontentloaded",
    }),
  ]);

  await stagePage
    .getByText(joinCode, { exact: false })
    .first()
    .waitFor({ state: "visible", timeout: 15000 });

  // Mobile participant ("Ana Costa") joins via real UI
  const nameInput = mobilePage
    .locator("input[type='text'], input:not([type])")
    .first();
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

  // 18 simulated participants join via real public API
  const simParticipants: JoinedParticipant[] = [];
  for (const p of DEMO_PARTICIPANTS.slice(1, 19)) {
    const joined = await apiJson<JoinedParticipant>(
      options.apiUrl,
      `/api/public/quiz-sessions/${joinCode}/join`,
      {
        method: "POST",
        body: { displayName: p.name },
      },
    );
    simParticipants.push(joined);
  }
  await stagePage.waitForTimeout(1000);

  // 3. Start quiz session
  await apiJson(options.apiUrl, `/api/quiz-sessions/${sessionId}/start`, {
    method: "POST",
    hostToken,
    body: {},
  });
  await stagePage.waitForTimeout(700);

  // Helper to run a question cleanly
  const runQuestion = async (qIdx: number, showLeaderboard: boolean) => {
    const question = quiz.questions[qIdx];
    const optionsList = question?.options ?? [];
    const correctOptId =
      optionsList.find((o) => o.isCorrect)?.id ?? optionsList[0]?.id;
    const wrongOptIds = optionsList
      .filter((o) => o.id !== correctOptId)
      .map((o) => o.id);

    await apiJson(
      options.apiUrl,
      `/api/quiz-sessions/${sessionId}/start-question`,
      {
        method: "POST",
        hostToken,
        body: {},
      },
    );
    await stagePage.waitForTimeout(800);

    // Mobile participant clicks the correct answer in UI
    const correctText = quizData.questions[qIdx]!.options.find(
      (o) => o.isCorrect,
    )!.text;
    const answerBtn = mobilePage
      .getByRole("button", { name: new RegExp(correctText, "i") })
      .first();
    if (await answerBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      await answerBtn.click();
    }

    // Simulated participants submit real answers staggered for live response counter
    for (let i = 0; i < simParticipants.length; i++) {
      const sp = simParticipants[i]!;
      const pickCorrect = i < 12; // ~67% correct for realistic distribution bars
      const chosenOptionId = pickCorrect
        ? correctOptId
        : (wrongOptIds[i % Math.max(1, wrongOptIds.length)] ?? correctOptId);

      await apiJson(
        options.apiUrl,
        `/api/public/quiz-sessions/${sessionId}/answers`,
        {
          method: "POST",
          body: {
            participantId: sp.participantId,
            participantToken: sp.participantToken,
            payload: { optionId: chosenOptionId },
          },
        },
      ).catch(() => {});
      if (i % 4 === 0) await stagePage.waitForTimeout(120);
    }

    await stagePage.waitForTimeout(900);
    await apiJson(
      options.apiUrl,
      `/api/quiz-sessions/${sessionId}/close-question`,
      {
        method: "POST",
        hostToken,
        body: {},
      },
    );
    await stagePage.waitForTimeout(450);

    await apiJson(
      options.apiUrl,
      `/api/quiz-sessions/${sessionId}/reveal-answer`,
      {
        method: "POST",
        hostToken,
        body: {},
      },
    );
    await stagePage.waitForTimeout(1800);

    if (showLeaderboard) {
      await apiJson(
        options.apiUrl,
        `/api/quiz-sessions/${sessionId}/leaderboard`,
        {
          method: "POST",
          hostToken,
          body: {},
        },
      );
      await stagePage.waitForTimeout(1800);
    }
  };

  // Run Q1 with distribution + leaderboard
  await runQuestion(0, true);

  // Advance to Q2 and run it
  await apiJson(options.apiUrl, `/api/quiz-sessions/${sessionId}/next`, {
    method: "POST",
    hostToken,
    body: {},
  });
  await stagePage.waitForTimeout(500);
  await runQuestion(1, false);

  // 4. Finish Quiz & Trigger 3D Cinematic Podium!
  await apiJson(options.apiUrl, `/api/quiz-sessions/${sessionId}/finish`, {
    method: "POST",
    hostToken,
    body: {},
  });
  await stagePage.waitForTimeout(500);

  for (const action of [
    "prepare",
    "start",
    "reveal-bronze",
    "reveal-silver",
    "reveal-champion",
  ]) {
    await apiJson(
      options.apiUrl,
      `/api/quiz-sessions/${sessionId}/podium/${action}`,
      {
        method: "POST",
        hostToken,
        body: {},
      },
    ).catch(() => {});
    await stagePage.waitForTimeout(action === "reveal-champion" ? 2200 : 750);
  }

  // Capture crisp screenshot of the Live Quiz Cinematic Podium
  const screenshotPath = path.join(SCREENSHOTS_DIR, "live-quiz.png");
  await stagePage.screenshot({ path: screenshotPath, fullPage: false });

  if (pageErrors.length > 0) {
    throw new Error(`Live Quiz scene errors: ${pageErrors.join(" | ")}`);
  }

  const [stageRec] = await Promise.all([
    finalizeRecording(stagePage, stageCtx, "live-quiz-stage.mp4", {
      trimStartSec: 0.6,
      maxDurationSec: 18.0,
    }),
    finalizeRecording(mobilePage, mobileCtx, "live-quiz-mobile.mp4", {
      trimStartSec: 0.6,
      maxDurationSec: 18.0,
    }),
  ]);

  return {
    module: "live-quiz",
    stageFile: "live-quiz-stage.mp4",
    mobileFile: "live-quiz-mobile.mp4",
    screenshotFile: "live-quiz.png",
    durationSec: stageRec.durationSec,
    recordedAt: new Date().toISOString(),
  };
}
