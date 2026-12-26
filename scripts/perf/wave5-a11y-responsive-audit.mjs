import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE_URL = process.env.W5_BASE_URL || "http://127.0.0.1:3200";
const OUT_FILE =
  process.env.W5_OUT_FILE ||
  "docs/roadmap/frontend-engineering-2.0/evidence/wave-05/baseline-b76f6e4.json";
const COMMIT_SHA = process.env.W5_COMMIT_SHA || "b76f6e4";

const VIEWPORTS = [
  { name: "320x568", width: 320, height: 568 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
];

const ROUTES = [
  { id: "catalog", path: "/" },
  { id: "live-presentations", path: "/presentations" },
  { id: "live-quiz", path: "/quiz" },
  { id: "word-cloud", path: "/word-cloud" },
  { id: "live-raffle", path: "/raffle" },
  { id: "mascot-racer", path: "/mascot-racer" },
  { id: "settings", path: "/settings" },
];

const THEME_FAMILIES = [
  "default",
  "emerald",
  "ocean",
  "amber",
  "violet",
  "slate",
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // Authenticate via API in browser context so cookies are set
  const loginRes = await page.request.post(`${BASE_URL}/api/auth/login`, {
    data: { email: "admin@meetstack.local", password: "AdminPassword123!" },
  });
  if (!loginRes.ok()) {
    throw new Error(`Login failed: HTTP ${loginRes.status()}`);
  }

  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);

  // 1. Responsive Matrix across 6 viewports x 7 routes
  const responsiveMatrix = [];
  for (const route of ROUTES) {
    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const overflowX = doc.scrollWidth > window.innerWidth + 1;
        const h1 = document.querySelector("h1")?.textContent?.trim() || null;
        const main = Boolean(document.querySelector("main#main-content"));
        const skipLink = Boolean(document.querySelector('a[href="#main-content"]'));
        // Check small interactive touch targets on mobile (< 768px)
        const smallTargets = [];
        if (window.innerWidth < 768) {
          for (const el of document.querySelectorAll("button, a[href], select, input[type='checkbox']")) {
            const style = window.getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;
            if (el.classList.contains("sr-only")) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.width < 40 || r.height < 40) {
              smallTargets.push({
                tag: el.tagName.toLowerCase(),
                text: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40),
                w: Math.round(r.width),
                h: Math.round(r.height),
              });
            }
          }
        }
        return {
          overflowX,
          scrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          h1,
          hasMainId: main,
          hasSkipLink: skipLink,
          smallTargetCount: smallTargets.length,
          smallTargetsSample: smallTargets.slice(0, 5),
        };
      });
      responsiveMatrix.push({
        route: route.id,
        path: route.path,
        viewport: vp.name,
        ...metrics,
      });
    }
  }

  // 2. axe-core WCAG 2.2 AA audit on all routes (desktop 1440x900)
  await page.setViewportSize({ width: 1440, height: 900 });
  const axeResults = [];
  for (const route of ROUTES) {
    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    axeResults.push({
      route: route.id,
      path: route.path,
      violationCount: result.violations.length,
      violations: result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        tags: v.tags,
        nodeCount: v.nodes.length,
        targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      })),
    });
  }

  // 3. Theme Matrix (6 families x Light/Dark) contrast check on catalog
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  const themeResults = [];
  for (const theme of THEME_FAMILIES) {
    for (const mode of ["light", "dark"]) {
      await page.evaluate(
        ({ theme, mode }) => {
          document.documentElement.dataset.theme = theme;
          document.documentElement.classList.toggle("dark", mode === "dark");
        },
        { theme, mode },
      );
      await page.waitForTimeout(150);
      const contrastCheck = await new AxeBuilder({ page })
        .withRules(["color-contrast"])
        .analyze();
      themeResults.push({
        theme,
        mode,
        contrastViolations: contrastCheck.violations.reduce(
          (acc, v) => acc + v.nodes.length,
          0,
        ),
        sample: contrastCheck.violations
          .flatMap((v) => v.nodes.slice(0, 2).map((n) => n.target.join(" ")))
          .slice(0, 3),
      });
    }
  }

  // 4. Manual & Interactive Checks (skip link, reduced motion toggle, MascotRacer canvas)
  await page.evaluate(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.dataset.motion = "normal";
  });
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  const firstFocused = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    href: document.activeElement?.getAttribute("href"),
    text: document.activeElement?.textContent?.trim(),
  }));
  let skipLinkWorked = false;
  if (firstFocused.href === "#main-content") {
    await page.keyboard.press("Enter");
    skipLinkWorked = await page.evaluate(
      () => document.activeElement?.id === "main-content",
    );
  }

  // Dynamic reduced-motion & real MascotRacerThreeCanvas mount check
  await page.goto(`${BASE_URL}/mascot-racer`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  // Capture contextual delete button label presence/format without logging user-entered titles
  const mascotDeleteLabelCheck = await page.evaluate(() => {
    const labels = Array.from(
      document.querySelectorAll('[data-testid^="racer-delete-"]'),
    ).map((el) => el.getAttribute("aria-label") || "");
    return {
      count: labels.length,
      allNonEmpty: labels.every((l) => l.trim().length > 0),
      allContextualized: labels.every((l) => l.includes(":")),
    };
  });
  // Try launching an existing race or creating a new race session so MascotRacerThreeCanvas mounts
  let canvasMounted = false;
  let canvasMotionNormal = null;
  let canvasMotionReduced = null;
  const launchBtn = page.locator('[data-testid^="racer-launch-"]').first();
  if ((await launchBtn.count()) > 0 && (await launchBtn.isEnabled())) {
    await launchBtn.click();
    await page.waitForTimeout(1200);
  }
  await page.evaluate(() => {
    document.documentElement.dataset.motion = "normal";
  });
  await page.waitForTimeout(200);
  canvasMotionNormal = await page.evaluate(() => ({
    motionDataset: document.documentElement.dataset.motion,
    hasCanvas: Boolean(document.querySelector("canvas")),
    canvasCount: document.querySelectorAll("canvas").length,
    canvasDataMotion: document.querySelector("canvas")?.getAttribute("data-motion") || null,
  }));
  await page.evaluate(() => {
    document.documentElement.dataset.motion = "reduced";
  });
  await page.waitForTimeout(200);
  canvasMotionReduced = await page.evaluate(() => ({
    motionDataset: document.documentElement.dataset.motion,
    hasCanvas: Boolean(document.querySelector("canvas")),
    canvasCount: document.querySelectorAll("canvas").length,
    canvasDataMotion: document.querySelector("canvas")?.getAttribute("data-motion") || null,
  }));
  canvasMounted = canvasMotionReduced.hasCanvas || canvasMotionNormal.hasCanvas;

  // Dialog focus trap & return check on /settings (AdminSearchDialog)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE_URL}/settings`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const searchTrigger = page.locator('[data-testid="admin-search-trigger"]');
  let dialogFocusReturnOk = false;
  if ((await searchTrigger.count()) > 0) {
    await searchTrigger.focus();
    await searchTrigger.click();
    await page.waitForTimeout(250);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    dialogFocusReturnOk = await page.evaluate(() => {
      const active = document.activeElement;
      return active?.getAttribute("data-testid") === "admin-search-trigger";
    });
  }

  // Targeted screenshots (Light-mode WorkspaceHome & /settings H1)
  const shotDir = process.env.W5_SHOT_DIR || null;
  if (shotDir) {
    fs.mkdirSync(shotDir, { recursive: true });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "default";
      document.documentElement.classList.remove("dark");
    });
    await page.goto(`${BASE_URL}/settings`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotDir, "settings-h1-light.png") });
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotDir, "workspace-home-light.png") });
  }

  const mascotCheck = {
    canvasMounted,
    mascotDeleteLabelCheck,
    canvasMotionNormal,
    canvasMotionReduced,
    motionDataset: canvasMotionReduced.motionDataset,
    hasCanvas: canvasMotionReduced.hasCanvas,
    canvasCount: canvasMotionReduced.canvasCount,
  };

  // Distinct axe-core metrics: violated rules, affected nodes, failing scenarios
  const violatedRuleIds = new Set();
  let totalAffectedNodes = 0;
  let criticalOrSeriousRuleCount = 0;
  let failingScenarioCount = 0;
  for (const r of axeResults) {
    if (r.violations.length > 0) failingScenarioCount += 1;
    for (const v of r.violations) {
      violatedRuleIds.add(v.id);
      totalAffectedNodes += v.nodeCount;
      if (v.impact === "critical" || v.impact === "serious") {
        criticalOrSeriousRuleCount += 1;
      }
    }
  }

  const report = {
    commitSha: COMMIT_SHA,
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    summary: {
      totalResponsiveChecks: responsiveMatrix.length,
      overflowFailures: responsiveMatrix.filter((r) => r.overflowX).length,
      missingH1Routes: [
        ...new Set(responsiveMatrix.filter((r) => !r.h1).map((r) => r.route)),
      ],
      violatedRuleIds: [...violatedRuleIds],
      violatedRuleCount: violatedRuleIds.size,
      totalAffectedNodes,
      failingScenarioCount,
      totalAxeViolations: axeResults.reduce((a, r) => a + r.violationCount, 0),
      criticalOrSeriousAxe: criticalOrSeriousRuleCount,
      skipLinkWorked,
      dialogFocusReturnOk,
      mascotCanvasMounted: canvasMounted,
      themeContrastTotalNodes: themeResults.reduce(
        (a, t) => a + t.contrastViolations,
        0,
      ),
      consoleErrorCount: consoleErrors.length,
      pageErrorCount: pageErrors.length,
    },
    manualChecks: {
      firstFocused,
      skipLinkWorked,
      dialogFocusReturnOk,
      mascotCheck,
    },
    responsiveMatrix,
    axeResults,
    themeResults,
    consoleErrors: consoleErrors.slice(0, 20),
    pageErrors: pageErrors.slice(0, 20),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary, null, 2));

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
