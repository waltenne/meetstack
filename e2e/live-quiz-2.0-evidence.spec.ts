import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const API_URL = process.env.QUIZ_E2E_API_URL || "http://127.0.0.1:3092";
const EVIDENCE_DIR =
  process.env.QUIZ_E2E_OUT_DIR ||
  join(process.cwd(), "docs/live-quiz-experience-2.0/evidence/after");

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

test.describe("Live Quiz Experience 2.0 — E2E & Multi-Viewport Evidence", () => {
  test("verifies lifecycle, zero leakage, Socket.IO sync, and captures 6 viewports", async ({
    browser,
    baseURL,
  }) => {
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    const appBase =
      process.env.QUIZ_E2E_WEB_URL || baseURL || "http://127.0.0.1:5175";

    // Seed an operational published quiz with Game Show theme
    const quiz = await api<{ id: string }>("/api/quizzes", {
      method: "POST",
      body: JSON.stringify({
        title: "MeetStack Live Quiz 2.0 Showcase",
        description: "Demonstração completa de engajamento interativo",
        settings: {
          visualTheme: "gameshow",
          theme: "dark",
          accentColor: "#f59e0b",
          motionIntensity: "standard",
          preparationSeconds: 2,
          enableConfetti: true,
          audio: {
            enabled: true,
            soundTheme: "gameshow",
            backgroundMusic: true,
            soundEffects: true,
            musicVolume: 0.5,
            effectsVolume: 0.8,
            lobbyMusic: true,
            questionMusic: true,
            countdownEffect: true,
            celebrationMusic: true,
          },
        },
      }),
    });

    await api(`/api/quizzes/${quiz.id}/questions`, {
      method: "POST",
      body: JSON.stringify({
        type: "single_choice",
        title:
          "Qual protocolo garante sincronização autoritativa em tempo real no MeetStack?",
        timeLimitSeconds: 30,
        scoringMode: "time_based",
        maxPoints: 1000,
        explanation:
          "O MeetStack usa Socket.IO (/quiz) com stateVersion monotônico e deadline no servidor.",
        options: [
          {
            id: "opt-a",
            content: "Socket.IO (/quiz)",
            position: 0,
            isCorrect: true,
          },
          {
            id: "opt-b",
            content: "Polling legado 10s",
            position: 1,
            isCorrect: false,
          },
          {
            id: "opt-c",
            content: "FTP Passivo",
            position: 2,
            isCorrect: false,
          },
          { id: "opt-d", content: "SMTP Relay", position: 3, isCorrect: false },
        ],
      }),
    });
    await api(`/api/quizzes/${quiz.id}/publish`, { method: "POST" });

    // Seed an archived quiz to prove QA-01 (MUST NOT appear in Recent Interactions)
    const arch = await api<{ id: string }>("/api/quizzes", {
      method: "POST",
      body: JSON.stringify({ title: "Quiz Arquivado Invisivel" }),
    });
    await api(`/api/quizzes/${arch.id}/archive`, { method: "POST" });

    // Start live session
    const session = await api<{
      sessionId: string;
      joinCode: string;
      hostToken: string;
    }>(`/api/quizzes/${quiz.id}/sessions`, { method: "POST" });

    const hostHeaders = { Authorization: `Bearer ${session.hostToken}` };

    // Join 2 participants
    const p1 = await api<{ participantId: string; participantToken: string }>(
      `/api/public/quiz-sessions/${session.joinCode}/join`,
      { method: "POST", body: JSON.stringify({ displayName: "Ana Costa" }) },
    );
    await api(`/api/public/quiz-sessions/${session.joinCode}/join`, {
      method: "POST",
      body: JSON.stringify({ displayName: "Bruno Lima" }),
    });

    // 1. Interaction Hub — Desktop 1440x900 & Tablet 768x1024
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const hubPage = await desktopCtx.newPage();
    await hubPage.goto(`${appBase}/tools/live-interactions`, {
      waitUntil: "domcontentloaded",
    });
    await hubPage.waitForSelector('[data-testid="hub-active-sessions"]', {
      timeout: 10000,
    });
    // QA-01: Archived quiz must NOT appear in Recent Interactions
    await expect(hubPage.locator("body")).not.toContainText(
      "Quiz Arquivado Invisivel",
    );
    await hubPage.screenshot({
      path: join(EVIDENCE_DIR, "01-interaction-hub-1440x900.png"),
      fullPage: true,
    });

    await hubPage.setViewportSize({ width: 768, height: 1024 });
    await hubPage.waitForTimeout(300);
    await hubPage.screenshot({
      path: join(EVIDENCE_DIR, "02-interaction-hub-768x1024.png"),
      fullPage: true,
    });

    // 2. Stage 1920x1080 & 2560x1440
    const stageCtx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    const stagePage = await stageCtx.newPage();
    await stagePage.goto(`${appBase}/interactions/stage/${session.joinCode}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(stagePage.locator("h1")).toContainText(session.joinCode, {
      timeout: 10000,
    });
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "03-stage-lobby-1920x1080.png"),
    });

    // Open question
    await api(`/api/quiz-sessions/${session.sessionId}/start`, {
      method: "POST",
      headers: hostHeaders,
    });
    await api(`/api/quiz-sessions/${session.sessionId}/start-question`, {
      method: "POST",
      headers: hostHeaders,
    });
    await expect(stagePage.locator("h1"))
      .toContainText("Socket.IO", {
        timeout: 8000,
      })
      .catch(async () => {
        await expect(stagePage.locator("body")).toContainText("Socket.IO", {
          timeout: 8000,
        });
      });
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "04-stage-question-open-1920x1080.png"),
    });

    // 2560x1440 Stage QHD check
    await stagePage.setViewportSize({ width: 2560, height: 1440 });
    await stagePage.waitForTimeout(300);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "05-stage-question-open-2560x1440.png"),
    });
    await stagePage.setViewportSize({ width: 1920, height: 1080 });

    // 3. Mobile Participant (360x800 & 390x844)
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.addInitScript(
      ({ code, data }) => {
        localStorage.setItem(
          `meetstack_quiz_p_${code.toUpperCase()}`,
          JSON.stringify(data),
        );
      },
      {
        code: session.joinCode,
        data: {
          sessionId: session.sessionId,
          participantId: p1.participantId,
          participantToken: p1.participantToken,
        },
      },
    );
    await mobilePage.goto(
      `${appBase}/interactions/session/${session.joinCode}`,
      {
        waitUntil: "domcontentloaded",
      },
    );
    await expect(mobilePage.locator("body")).toContainText(
      "Socket.IO (/quiz)",
      {
        timeout: 10000,
      },
    );
    await mobilePage.screenshot({
      path: join(EVIDENCE_DIR, "06-participant-open-390x844.png"),
    });

    // Click correct option on mobile -> verify QA-10 (0 pts before reveal!)
    await mobilePage.getByRole("button", { name: /Socket\.IO/i }).click();
    await expect(mobilePage.locator("body")).toContainText("Resposta enviada", {
      timeout: 8000,
    });
    await expect(mobilePage.locator("header")).toContainText("0 pts");
    await mobilePage.setViewportSize({ width: 360, height: 800 });
    await mobilePage.waitForTimeout(250);
    await mobilePage.screenshot({
      path: join(EVIDENCE_DIR, "07-participant-submitted-360x800.png"),
    });

    // Reveal answer -> Stage & Participant sync via Socket.IO
    await api(`/api/quiz-sessions/${session.sessionId}/reveal-answer`, {
      method: "POST",
      headers: hostHeaders,
    });
    await expect(stagePage.locator("body")).toContainText("Resposta revelada", {
      timeout: 8000,
    });
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "08-stage-answer-reveal-1920x1080.png"),
    });

    await mobilePage.setViewportSize({ width: 390, height: 844 });
    await expect(mobilePage.locator("body")).toContainText("Resposta correta", {
      timeout: 8000,
    });
    await mobilePage.screenshot({
      path: join(EVIDENCE_DIR, "09-participant-reveal-390x844.png"),
    });

    // Final Podium
    await api(`/api/quiz-sessions/${session.sessionId}/finish`, {
      method: "POST",
      headers: hostHeaders,
    });
    await expect(stagePage.locator("body")).toContainText("Pódio Final", {
      timeout: 8000,
    });
    await stagePage.waitForTimeout(700);
    await stagePage.screenshot({
      path: join(EVIDENCE_DIR, "10-stage-final-podium-1920x1080.png"),
    });

    await desktopCtx.close();
    await stageCtx.close();
    await mobileCtx.close();
  });
});
