import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  path.resolve(process.cwd(), "artifacts", "qa-live");
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

async function main() {
  console.log("Starting Live Q&A validation...");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();

  const page = await context.newPage();
  await page.goto("http://localhost:3000/live-presentations");
  await page.waitForLoadState("networkidle");
  console.log("Loaded /live-presentations");

  // If a deck card is visible in library, click it to enter preparation
  const deckCard = page.locator("div.group.rounded-2xl.bg-card").first();
  if (await deckCard.isVisible()) {
    console.log("Found deck card in library, clicking to open details...");
    await deckCard.click();
    await page.waitForTimeout(500);
  }

  // Check if we need to start or resume session
  let sessionCode = "";
  let hostToken = "";

  const liveBadge = page.locator("text=AO VIVO:");
  if (await liveBadge.isVisible()) {
    console.log("Session already active, reading active session...");
    const activeSessionStr = await page.evaluate(() =>
      localStorage.getItem("meetstack_active_session"),
    );
    const activeSession = JSON.parse(activeSessionStr!);
    sessionCode = activeSession.code;
    hostToken = activeSession.hostToken;
  } else {
    const startBtn = page
      .locator('button:has-text("Iniciar Sessão ao Vivo")')
      .first();
    await startBtn.waitFor({ state: "visible", timeout: 10000 });
    await startBtn.click();
    console.log("Clicked Iniciar Sessão ao Vivo");

    await page.waitForFunction(
      () => {
        return !!localStorage.getItem("meetstack_active_session");
      },
      { timeout: 10000 },
    );

    const activeSessionStr = await page.evaluate(() =>
      localStorage.getItem("meetstack_active_session"),
    );
    const activeSession = JSON.parse(activeSessionStr!);
    sessionCode = activeSession.code;
    hostToken = activeSession.hostToken;
  }

  console.log(
    `Using Session: ${sessionCode} with hostToken: ${hostToken.substring(0, 10)}...`,
  );

  // Page 1: Remote Control (Presenter)
  const pageRemote = await context.newPage();
  await pageRemote.setViewportSize({ width: 420, height: 860 });
  await pageRemote.goto(
    `http://localhost:3000/remote/${sessionCode}?token=${hostToken}`,
  );
  await pageRemote.waitForLoadState("networkidle");
  console.log("Remote Control loaded");

  // Page 2: Stage (Telão)
  const pageStage = await context.newPage();
  await pageStage.setViewportSize({ width: 1920, height: 1080 });
  await pageStage.goto(`http://localhost:3000/stage/${sessionCode}`);
  await pageStage.waitForLoadState("networkidle");
  console.log("Stage loaded");

  // Page 3: Audience 1 (Plateia Mobile)
  const pageAudience1 = await context.newPage();
  await pageAudience1.setViewportSize({ width: 360, height: 780 });
  await pageAudience1.goto(`http://localhost:3000/session/${sessionCode}`);
  await pageAudience1.waitForLoadState("networkidle");
  console.log("Audience 1 loaded");

  // 1. Apresentador abre a rodada de perguntas no Remote
  console.log("Opening Q&A configuration on Remote...");
  const qaBtn = pageRemote.locator('button:has-text("Perguntas")').first();
  await qaBtn.waitFor({ state: "visible", timeout: 5000 });
  await qaBtn.click();
  await pageRemote.waitForTimeout(600);

  // If modal has "Abrir perguntas", configure and open
  const submitOpenBtn = pageRemote.locator(
    'button:has-text("Abrir perguntas")',
  );
  if (await submitOpenBtn.isVisible()) {
    console.log("Modal visible. Setting options...");
    // Target: 5
    const target5 = pageRemote.locator('button:has-text("5")').first();
    if (await target5.isVisible()) await target5.click();

    // Duration: 10 min
    const duration10 = pageRemote.locator('button:has-text("10 min")').first();
    if (await duration10.isVisible()) await duration10.click();

    // Moderação: manual ("Com moderação")
    const modManual = pageRemote
      .locator('button:has-text("Com moderação")')
      .first();
    if (await modManual.isVisible()) await modManual.click();

    await submitOpenBtn.click();
    console.log("Clicked Abrir perguntas");
    await pageRemote.waitForTimeout(1000);
  }

  // 2. Audience submits questions
  console.log("Audience submitting questions...");
  const audTab = pageAudience1.locator('button:has-text("Perguntas")');
  await audTab.waitFor({ state: "visible", timeout: 5000 });
  await audTab.click();
  await pageAudience1.waitForTimeout(500);

  // Submit Question 1
  const textarea = pageAudience1.locator("textarea");
  await textarea.fill(
    "Como funciona a resiliência offline do MeetStack no palco?",
  );
  const nameInput = pageAudience1.locator('input[placeholder*="opcional"]');
  if (await nameInput.isVisible()) {
    await nameInput.fill("Carlos Dev");
  }
  await pageAudience1.click('button:has-text("Enviar pergunta")');
  console.log("Submitted question 1");
  await pageAudience1.waitForTimeout(800);

  // Submit Question 2
  await textarea.fill(
    "Qual o impacto das reações em tempo real na conexão do celular?",
  );
  await pageAudience1.click('button:has-text("Enviar pergunta")');
  console.log("Submitted question 2");
  await pageAudience1.waitForTimeout(800);

  // 3. Remote controls queue
  console.log("Presenter managing queue...");
  await pageRemote.waitForTimeout(1000);

  // Publish first question (without projecting)
  const publishBtn = pageRemote.locator('button:has-text("Publicar")').first();
  if (await publishBtn.isVisible()) {
    await publishBtn.click();
    console.log("Published question 1");
    await pageRemote.waitForTimeout(800);
  }

  // Highlight second question on Stage
  const highlightBtn = pageRemote
    .locator('button:has-text("Mostrar no telão")')
    .first();
  if (await highlightBtn.isVisible()) {
    await highlightBtn.click();
    console.log("Highlighted question on stage");
    await pageRemote.waitForTimeout(1000);
  }

  // 4. Reactions from Audience
  console.log("Audience reacting to highlighted question...");
  const heartReaction = pageAudience1.locator(
    'button[aria-label="Reagir com Amei"]',
  );
  if (await heartReaction.isVisible()) {
    await heartReaction.click();
    await pageAudience1.waitForTimeout(600);
    await heartReaction.click();
    await pageAudience1.waitForTimeout(600);
    const clapReaction = pageAudience1.locator(
      'button[aria-label="Reagir com Palmas"]',
    );
    if (await clapReaction.isVisible()) {
      await clapReaction.click();
    }
  }

  await pageRemote.waitForTimeout(1200);
  await pageStage.waitForTimeout(1200);

  // Capture Screenshots
  console.log("Capturing screenshots for artifacts...");
  const remotePath = path.join(ARTIFACT_DIR, "qa-remote-control.png");
  const stagePath = path.join(ARTIFACT_DIR, "qa-stage-highlight.png");
  const audiencePath = path.join(ARTIFACT_DIR, "qa-audience-mobile.png");

  await pageRemote.screenshot({ path: remotePath });
  await pageStage.screenshot({ path: stagePath });
  await pageAudience1.screenshot({ path: audiencePath });
  console.log("Screenshots captured successfully!");

  // 5. Test "Marcar como respondida"
  const answerBtn = pageRemote
    .locator('button:has-text("Marcar como respondida")')
    .first();
  if (await answerBtn.isVisible()) {
    await answerBtn.click();
    console.log("Marked question as answered");
    await pageRemote.waitForTimeout(1000);
  }

  // 6. Test "Voltar aos slides"
  const backSlidesBtn = pageRemote.locator(
    'button:has-text("Voltar aos slides")',
  );
  if (await backSlidesBtn.isVisible()) {
    await backSlidesBtn.click();
    console.log("Returned to slides");
    await pageRemote.waitForTimeout(1000);
    const stageSlidePillPath = path.join(
      ARTIFACT_DIR,
      "qa-stage-discrete-pill.png",
    );
    await pageStage.screenshot({ path: stageSlidePillPath });
  }

  await browser.close();
  console.log("Live Q&A validation finished cleanly!");
}

main().catch((err) => {
  console.error("Error running validation script:", err);
  process.exit(1);
});
