import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const EVIDENCE_ROOT = path.resolve(
  process.cwd(),
  "docs/live-engagement-experience/evidence/after",
);

const VIEWPORTS = [
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "laptop-1366x768", width: 1366, height: 768 },
  { name: "desktop-1920x1080", width: 1920, height: 1080 },
  { name: "qhd-2560x1440", width: 2560, height: 1440 },
];

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

test.use({
  baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
});

test.describe("Live Engagement Experience 2.0 — E2E & Visual Evidence", () => {
  test("Word Cloud: Catalog, Create Modal, Immersive Studio, Preview, Simulation & Persistence", async ({
    page,
  }) => {
    const outDir = path.join(EVIDENCE_ROOT, "word-cloud");
    ensureDir(outDir);

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/tools/live-interactions?tool=wordcloud");
    await expect(page.getByText("Nuvens de palavras").first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: path.join(outDir, "catalog-dark-1366x768.png"),
      fullPage: true,
    });

    // Open Create Modal
    await page
      .getByRole("button", { name: /Nova nuvem/i })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({
      path: path.join(outDir, "create-modal-1366x768.png"),
    });

    // Create Word Cloud and open Studio
    const uniqueTitle = `Nuvem E2E ${Date.now()}`;
    await page.locator("#create-resource-name").fill(uniqueTitle);
    await page.getByRole("button", { name: /Criar e abrir Studio/i }).click();

    await expect(page.getByTestId("studio-shell")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("studio-canvas")).toBeVisible();
    await expect(page.getByTestId("studio-inspector")).toBeVisible();

    // Capture Studio Stage Preview (dark)
    await page.screenshot({
      path: path.join(outDir, "studio-stage-dark-1366x768.png"),
    });

    // Switch visualization to Tag Wall & Treemap
    await page.getByRole("button", { name: "Tag Wall" }).first().click();
    await page.getByRole("button", { name: "Treemap" }).first().click();
    await page.screenshot({
      path: path.join(outDir, "studio-treemap-1366x768.png"),
    });

    // Simulate response live
    await page.getByPlaceholder("Simular palavra...").fill("MeetStack2");
    await page.getByRole("button", { name: /^Simular$/i }).click();
    await expect(page.getByText("MeetStack2").first()).toBeVisible();

    // Switch Preview to Audience (Mobile)
    await page.getByRole("tab", { name: "Participante" }).click();
    await page.screenshot({
      path: path.join(outDir, "studio-audience-preview-1366x768.png"),
    });

    // Open Advanced Normalization & Aliases Sheet
    await page.getByRole("button", { name: /Avançado/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({
      path: path.join(outDir, "studio-sheet-1366x768.png"),
    });
    await page.keyboard.press("Escape");

    // Light mode screenshot
    await page.evaluate(() => {
      document.documentElement.classList.remove("dark");
    });
    await page.getByRole("tab", { name: "Telão" }).click();
    await page.screenshot({
      path: path.join(outDir, "studio-stage-light-1366x768.png"),
    });
  });

  test("Interaction Hub, Presentation, Draw, Quiz & Mascot Racer Visual Capture", async ({
    page,
  }) => {
    // 1. Interaction Hub (Dark + Light)
    const hubDir = path.join(EVIDENCE_ROOT, "interaction-hub");
    ensureDir(hubDir);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/tools/live-interactions");
    await expect(page.getByTestId("interaction-hub")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: path.join(hubDir, "hub-dark-1366x768.png"),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.documentElement.classList.remove("dark");
    });
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(hubDir, "hub-light-1366x768.png"),
      fullPage: true,
    });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
    });

    // 2. Quiz Catalog & Immersive Studio
    const quizDir = path.join(EVIDENCE_ROOT, "quiz");
    ensureDir(quizDir);
    await page.goto("/tools/live-interactions?tool=quiz");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(quizDir, "catalog-dark-1366x768.png"),
      fullPage: true,
    });
    // Create a quiz from Interaction Hub quick create and capture Quiz Studio
    await page.goto("/tools/live-interactions");
    await expect(page.getByTestId("interaction-hub")).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole("button", { name: /Novo Quiz/i }).click();
    await page.locator("#create-resource-name").fill(`Quiz E2E ${Date.now()}`);
    await page.getByRole("button", { name: /Criar e abrir Studio/i }).click();
    await expect(page.getByTestId("quiz-studio")).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: path.join(quizDir, "studio-dark-1366x768.png"),
    });

    // 3. Presentation Studio Catalog & Immersive Studio
    const presDir = path.join(EVIDENCE_ROOT, "presentation");
    ensureDir(presDir);
    await page.goto("/tools/live-presentations");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(presDir, "catalog-dark-1366x768.png"),
      fullPage: true,
    });
    const demoBtn = page.getByRole("button", { name: /Carregar Demo/i });
    if (await demoBtn.isVisible()) {
      await demoBtn.click();
      await page.waitForTimeout(800);
    }
    const studioVisible = await page.getByTestId("studio-shell").isVisible();
    if (!studioVisible) {
      const openStudioBtn = page
        .getByRole("button", { name: /Abrir Studio/i })
        .first();
      await expect(openStudioBtn).toBeVisible({ timeout: 10000 });
      await openStudioBtn.click();
    }
    await expect(page.getByTestId("studio-shell")).toBeVisible({
      timeout: 10000,
    });
    await page.screenshot({
      path: path.join(presDir, "studio-dark-1366x768.png"),
    });

    // Test custom speaker links (Linktree-style) and Audience Preview
    await page.getByRole("button", { name: /^Links/i }).click();
    await expect(page.getByTestId("presentation-links-panel")).toBeVisible();
    await page
      .getByTestId("speaker-link-title-input")
      .fill("GitHub do Palestrante");
    await page
      .getByTestId("speaker-link-url-input")
      .fill("https://github.com/meetstack");
    await page.getByTestId("speaker-link-add-btn").click();
    await page.getByRole("tab", { name: "Plateia" }).click();
    await expect(page.getByText("GitHub do Palestrante").first()).toBeVisible();
    await page.screenshot({
      path: path.join(presDir, "studio-links-audience-1366x768.png"),
    });

    // 4. Draw Studio Catalog & Immersive Studio
    const drawDir = path.join(EVIDENCE_ROOT, "draw");
    ensureDir(drawDir);
    await page.goto("/tools/raffle");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(drawDir, "catalog-dark-1366x768.png"),
      fullPage: true,
    });
    const drawStudioBtn = page
      .getByRole("button", { name: /^Studio$/i })
      .first();
    if (await drawStudioBtn.isVisible()) {
      await drawStudioBtn.click();
      await expect(page.getByTestId("studio-shell")).toBeVisible({
        timeout: 10000,
      });
      await page.getByRole("button", { name: /Simular sorteio/i }).click();
      await page.waitForTimeout(1100);
      await page.screenshot({
        path: path.join(drawDir, "studio-simulated-dark-1366x768.png"),
      });
    }

    // 5. Mascot Racer Catalog & Studio
    const racerDir = path.join(EVIDENCE_ROOT, "mascot-racer");
    ensureDir(racerDir);
    await page.goto("/tools/mascot-racer");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(racerDir, "catalog-dark-1366x768.png"),
      fullPage: true,
    });
    const newRaceBtn = page.getByTestId("racer-new-btn");
    if (await newRaceBtn.isVisible()) {
      await newRaceBtn.click();
      await expect(page.getByTestId("mascot-racer-editor")).toBeVisible({
        timeout: 10000,
      });
      await page.screenshot({
        path: path.join(racerDir, "studio-dark-1366x768.png"),
      });
    }

    // 6. Responsive matrix on Interaction Hub across all 5 required resolutions
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/tools/live-interactions");
      await page.waitForTimeout(400);
      await page.screenshot({
        path: path.join(hubDir, `responsive-${vp.name}.png`),
      });
    }
  });
});
