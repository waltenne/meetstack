import { test, expect } from "@playwright/test";
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const API_URL = process.env.QUIZ_E2E_API_URL || "http://127.0.0.1:3092";
const EVIDENCE_DIR =
  process.env.PODIUM_E2E_OUT_DIR ||
  join(process.cwd(), "docs/live-quiz-cinematic-podium/evidence");

async function api<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    throw new Error(`API ${path} failed (${res.status}): ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

async function seedFinishedSession(options: {
  title: string;
  style: "neon" | "awards" | "arcade" | "classic";
  reveal: "auto" | "manual";
  durationSeconds?: 10 | 20 | 30;
  players?: Array<{ name: string; correct: boolean }>;
}) {
  const quiz = await api<{ id: string }>("/api/quizzes", {
    method: "POST",
    body: JSON.stringify({
      title: options.title,
      description: "Cinematic Podium 3D E2E verification",
      settings: {
        visualTheme: "gameshow",
        theme: "dark",
        accentColor: "#00e5ff",
        motionIntensity: "standard",
        preparationSeconds: 0,
        enableConfetti: true,
        podium: {
          enabled: true,
          style: options.style,
          durationSeconds: options.durationSeconds ?? 20,
          reveal: options.reveal,
          quality: "high",
          effectsIntensity: "high",
          camera: true,
          confetti: true,
          particles: true,
          trophy: true,
          sound: true,
        },
      },
    }),
  });

  await api(`/api/quizzes/${quiz.id}/questions`, {
    method: "POST",
    body: JSON.stringify({
      type: "single_choice",
      title:
        "Qual biblioteca renderiza o Pódio Cinematográfico 3D do MeetStack?",
      timeLimitSeconds: 30,
      scoringMode: "time_based",
      maxPoints: 1000,
      options: [
        { id: "opt-1", content: "Three.js", position: 0, isCorrect: true },
        { id: "opt-2", content: "jQuery", position: 1, isCorrect: false },
      ],
    }),
  });
  await api(`/api/quizzes/${quiz.id}/publish`, { method: "POST" });

  const session = await api<{
    sessionId: string;
    joinCode: string;
    hostToken: string;
  }>(`/api/quizzes/${quiz.id}/sessions`, { method: "POST" });
  const hostHeaders = { Authorization: `Bearer ${session.hostToken}` };

  const players = options.players ?? [
    { name: "Ana Silva", correct: true },
    { name: "Lucas Mendes", correct: true },
    { name: "Mariana Costa", correct: true },
    { name: "Pedro Oliveira", correct: false },
  ];

  const joined: Array<{
    name: string;
    participantId: string;
    participantToken: string;
  }> = [];

  for (const p of players) {
    const res = await api<{ participantId: string; participantToken: string }>(
      `/api/public/quiz-sessions/${session.joinCode}/join`,
      { method: "POST", body: JSON.stringify({ displayName: p.name }) },
    );
    joined.push({ ...res, name: p.name });
  }

  await api(`/api/quiz-sessions/${session.sessionId}/start`, {
    method: "POST",
    headers: hostHeaders,
  });
  await api(`/api/quiz-sessions/${session.sessionId}/start-question`, {
    method: "POST",
    headers: hostHeaders,
  });

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    const j = joined[i]!;
    // Slight stagger so scores differ cleanly in time_based mode
    if (i > 0) await new Promise((r) => setTimeout(r, 80));
    await api(`/api/public/quiz-sessions/${session.sessionId}/answers`, {
      method: "POST",
      body: JSON.stringify({
        participantId: j.participantId,
        participantToken: j.participantToken,
        payload: {
          type: "single_choice",
          selectedOptionId: p.correct ? "opt-1" : "opt-2",
        },
      }),
    });
  }

  await api(`/api/quiz-sessions/${session.sessionId}/reveal-answer`, {
    method: "POST",
    headers: hostHeaders,
  });
  await api(`/api/quiz-sessions/${session.sessionId}/finish`, {
    method: "POST",
    headers: hostHeaders,
  });

  return { quiz, session, hostHeaders, joined };
}

test.describe("Live Quiz Experience 2.1 — Cinematic Podium 3D & Evidence", () => {
  test("verifies 3D WebGL Neon Arena ceremony phases, anti-leakage, Host/Participant sync, 4 themes, 2D fallback & video", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120000);
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    const appBase =
      process.env.QUIZ_E2E_WEB_URL || baseURL || "http://127.0.0.1:5175";

    // 1. Seed Neon Arena in manual reveal mode for deterministic phase screenshots & video
    const neon = await seedFinishedSession({
      title: "MeetStack Championship — Neon Arena",
      style: "neon",
      reveal: "manual",
    });

    // Stage context with video recording enabled (1920x1080)
    const stageCtx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      recordVideo: {
        dir: join(EVIDENCE_DIR, "raw-video"),
        size: { width: 1280, height: 720 },
      },
    });
    const stagePage = await stageCtx.newPage();
    const consoleErrors: string[] = [];
    stagePage.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await stagePage.goto(
      `${appBase}/interactions/stage/${neon.session.joinCode}`,
      { waitUntil: "domcontentloaded" },
    );

    // Wait for Cinematic Podium (3D WebGL or 2D fallback) to mount
    const podiumLocator = stagePage.locator(
      '[data-testid="cinematic-podium-3d"], [data-testid="cinematic-podium-fallback-2d"]',
    );
    await expect(podiumLocator.first()).toBeVisible({ timeout: 15000 });
    await stagePage.waitForTimeout(800);

    // Anti-leakage check during intro/idle: champion name MUST NOT appear on Stage yet!
    await expect(stagePage.locator("body")).not.toContainText("Ana Silva");

    // Start ceremony -> intro phase
    await api(`/api/quiz-sessions/${neon.session.sessionId}/podium/start`, {
      method: "POST",
      headers: neon.hostHeaders,
    });
    await stagePage.waitForTimeout(700);
    await expect(stagePage.locator("body")).not.toContainText("Ana Silva");
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "01-neon-intro-1920x1080.png"),
    });

    // Participant mobile view (390x844) during suspense — zero Three.js, zero champion leakage
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const mobilePage = await mobileCtx.newPage();
    const p1 = neon.joined[0]!;
    await mobilePage.addInitScript(
      ({ code, data }) => {
        localStorage.setItem(
          `meetstack_quiz_p_${code.toUpperCase()}`,
          JSON.stringify(data),
        );
      },
      {
        code: neon.session.joinCode,
        data: {
          sessionId: neon.session.sessionId,
          participantId: p1.participantId,
          participantToken: p1.participantToken,
        },
      },
    );
    await mobilePage.goto(
      `${appBase}/interactions/session/${neon.session.joinCode}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      mobilePage.locator('[data-testid="participant-podium-ceremony"]'),
    ).toBeVisible({ timeout: 10000 });
    // Verify zero WebGL canvas on participant
    expect(await mobilePage.locator("canvas").count()).toBe(0);
    await mobilePage.screenshot({
      path: join(EVIDENCE_DIR, "09-participant-suspense-390x844.png"),
    });

    // Reveal Bronze (3rd)
    await api(
      `/api/quiz-sessions/${neon.session.sessionId}/podium/reveal-bronze`,
      { method: "POST", headers: neon.hostHeaders },
    );
    await expect(stagePage.locator("body")).toContainText("Mariana Costa", {
      timeout: 8000,
    });
    await expect(stagePage.locator("body")).not.toContainText("Ana Silva");
    await stagePage.waitForTimeout(900);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "02-neon-bronze-1920x1080.png"),
    });

    // Reveal Silver (2nd)
    await api(
      `/api/quiz-sessions/${neon.session.sessionId}/podium/reveal-silver`,
      { method: "POST", headers: neon.hostHeaders },
    );
    await expect(stagePage.locator("body")).toContainText("Lucas Mendes", {
      timeout: 8000,
    });
    await expect(stagePage.locator("body")).not.toContainText("Ana Silva");
    await stagePage.waitForTimeout(900);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "03-neon-silver-1920x1080.png"),
    });

    // Champion Suspense (next from silver)
    await api(`/api/quiz-sessions/${neon.session.sessionId}/podium/next`, {
      method: "POST",
      headers: neon.hostHeaders,
    });
    await stagePage.waitForTimeout(900);
    await expect(stagePage.locator("body")).not.toContainText("Ana Silva");
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "04-neon-champion-suspense-1920x1080.png"),
    });

    // Reveal Champion (1st)
    await api(
      `/api/quiz-sessions/${neon.session.sessionId}/podium/reveal-champion`,
      { method: "POST", headers: neon.hostHeaders },
    );
    await expect(stagePage.locator("body")).toContainText("Ana Silva", {
      timeout: 8000,
    });
    await stagePage.waitForTimeout(1000);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "05-neon-champion-reveal-1920x1080.png"),
    });

    // Finale (complete podium)
    await api(`/api/quiz-sessions/${neon.session.sessionId}/podium/next`, {
      method: "POST",
      headers: neon.hostHeaders,
    });
    await stagePage.waitForTimeout(1000);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "06-neon-finale-1920x1080.png"),
    });

    // Check 1280x720 and 2560x1440 responsive Stage viewports
    await stagePage.setViewportSize({ width: 1280, height: 720 });
    await stagePage.waitForTimeout(500);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "07-neon-finale-1280x720.png"),
    });

    await stagePage.setViewportSize({ width: 2560, height: 1440 });
    await stagePage.waitForTimeout(500);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "08-neon-finale-2560x1440.png"),
    });

    // Participant after finale (360x800) — shows podium celebration badge
    await mobilePage.setViewportSize({ width: 360, height: 800 });
    await expect(mobilePage.locator("body")).toContainText("Pódio", {
      timeout: 8000,
    });
    await mobilePage.waitForTimeout(400);
    await mobilePage.screenshot({
      path: join(EVIDENCE_DIR, "10-participant-finale-360x800.png"),
    });

    // Save recorded video
    const videoPath = await stagePage.video()?.path();
    await stageCtx.close();
    if (videoPath && existsSync(videoPath)) {
      copyFileSync(
        videoPath,
        join(EVIDENCE_DIR, "cinematic-podium-ceremony.webm"),
      );
    }
    await mobileCtx.close();

    // 2. Capture remaining 3 themes (Awards, Arcade, Classic) at finale
    const themeCtx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    const themePage = await themeCtx.newPage();

    for (const [idx, style] of (
      ["awards", "arcade", "classic"] as const
    ).entries()) {
      const s = await seedFinishedSession({
        title: `MeetStack Championship — ${style.toUpperCase()}`,
        style,
        reveal: "manual",
      });
      await api(`/api/quiz-sessions/${s.session.sessionId}/podium/skip`, {
        method: "POST",
        headers: s.hostHeaders,
      });
      await themePage.goto(
        `${appBase}/interactions/stage/${s.session.joinCode}`,
        { waitUntil: "domcontentloaded" },
      );
      await expect(themePage.locator("body")).toContainText("Ana Silva", {
        timeout: 12000,
      });
      await themePage.waitForTimeout(900);
      await themePage.screenshot({
        path: join(EVIDENCE_DIR, `${11 + idx}-theme-${style}-1920x1080.png`),
      });
    }
    await themeCtx.close();

    // 3. Verify 2D Fallback when WebGL is unavailable
    const fallbackCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    const fallbackPage = await fallbackCtx.newPage();
    await fallbackPage.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (
          type === "webgl" ||
          type === "webgl2" ||
          type === "experimental-webgl"
        ) {
          return null;
        }
        return (orig as (...a: unknown[]) => unknown).apply(this, [
          type,
          ...args,
        ]);
      } as typeof orig;
    });
    await fallbackPage.goto(
      `${appBase}/interactions/stage/${neon.session.joinCode}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(
      fallbackPage.locator('[data-testid="cinematic-podium-fallback-2d"]'),
    ).toBeVisible({ timeout: 12000 });
    await expect(fallbackPage.locator("body")).toContainText("Ana Silva");
    await fallbackPage.waitForTimeout(500);
    await fallbackPage.screenshot({
      path: join(EVIDENCE_DIR, "14-fallback-2d-1280x720.png"),
    });
    await fallbackCtx.close();

    // Ensure zero console errors related to WebGL/Three crashes
    const criticalErrors = consoleErrors.filter(
      (e) => !e.includes("favicon") && !e.includes("404"),
    );
    expect(criticalErrors).toEqual([]);
  });
});
