import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import type { DemoLocale } from "../config/demo-data.js";
import {
  apiJson,
  ensureDirs,
  LOGS_DIR,
  readManifest,
  writeManifest,
  type SceneManifestEntry,
} from "./capture-utils.js";
import { startDemoServers } from "./server-manager.js";
import { recordDashboardScene } from "./scenes/01-dashboard.js";
import { recordLivePresentationsScene } from "./scenes/02-live-presentations.js";
import { recordLiveQuizScene } from "./scenes/03-live-quiz.js";
import { recordWordCloudScene } from "./scenes/04-word-cloud.js";
import { recordLiveDrawScene } from "./scenes/05-live-draw.js";
import { recordMascotRacerScene } from "./scenes/06-mascot-racer.js";

const ALL_MODULES = [
  "dashboard",
  "live-presentations",
  "live-quiz",
  "word-cloud",
  "live-draw",
  "mascot-racer",
] as const;

type ModuleId = (typeof ALL_MODULES)[number];

function parseArgs(): { modules: ModuleId[]; locale: DemoLocale } {
  const args = process.argv.slice(2);
  let moduleArg = process.env.MODULE || "all";
  let localeArg = process.env.LOCALE || "en";

  for (const arg of args) {
    if (arg.startsWith("--module=")) moduleArg = arg.slice("--module=".length);
    if (arg.startsWith("--locale=")) localeArg = arg.slice("--locale=".length);
  }

  const locale: DemoLocale = localeArg === "pt-BR" ? "pt-BR" : "en";
  if (moduleArg === "all" || !moduleArg) {
    return { modules: [...ALL_MODULES], locale };
  }

  const requested = moduleArg
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean) as ModuleId[];

  for (const m of requested) {
    if (!ALL_MODULES.includes(m)) {
      throw new Error(
        `Unknown module "${m}". Valid modules: ${ALL_MODULES.join(", ")}, all`,
      );
    }
  }
  return { modules: requested, locale };
}

async function main() {
  const { modules, locale } = parseArgs();
  ensureDirs();

  const logLines: string[] = [];
  const log = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    logLines.push(line);
  };

  log(
    `Starting MeetStack Demo Capture Engine (locale=${locale}, modules=${modules.join(",")})`,
  );
  const servers = await startDemoServers();
  log(
    `Isolated demo servers ready: API=${servers.apiUrl}, WEB=${servers.webUrl}`,
  );

  // Configure demo server user preferences so UI chrome matches the requested locale & dark mode
  await apiJson(servers.apiUrl, "/api/settings/preferences", {
    method: "PATCH",
    body: { language: locale, theme: "dark" },
  }).catch((err: unknown) => {
    log(`Warning: could not set /api/settings/preferences: ${String(err)}`);
  });

  const browser = await chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  const manifest = readManifest(locale);

  const runners: Record<ModuleId, () => Promise<SceneManifestEntry>> = {
    dashboard: () => recordDashboardScene(browser, { ...servers, locale }),
    "live-presentations": () =>
      recordLivePresentationsScene(browser, { ...servers, locale }),
    "live-quiz": () => recordLiveQuizScene(browser, { ...servers, locale }),
    "word-cloud": () => recordWordCloudScene(browser, { ...servers, locale }),
    "live-draw": () => recordLiveDrawScene(browser, { ...servers, locale }),
    "mascot-racer": () =>
      recordMascotRacerScene(browser, { ...servers, locale }),
  };

  try {
    for (const mod of modules) {
      const start = Date.now();
      log(`▶ Recording scene: ${mod}...`);
      const entry = await runners[mod]();
      manifest.scenes[mod] = entry;
      writeManifest(manifest);
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      log(
        `✓ Completed ${mod} in ${elapsed}s (clip=${entry.durationSec.toFixed(1)}s, screenshot=${entry.screenshotFile})`,
      );
    }
  } finally {
    await browser.close();
    await servers.stop();
    fs.writeFileSync(
      path.join(LOGS_DIR, "record.log"),
      logLines.join("\n") + "\n",
      "utf8",
    );
  }

  log(`All requested scenes recorded successfully! Manifest saved.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[demo-record] FATAL:", err);
  process.exit(1);
});
