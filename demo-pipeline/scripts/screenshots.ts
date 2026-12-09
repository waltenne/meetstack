import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { SCREENSHOTS_DIR } from "./capture-utils.js";
import { REPO_ROOT } from "./server-manager.js";

const DOCS_DEMO_DIR = path.join(REPO_ROOT, "docs/assets/demo");

const SCREENSHOT_MODULES = [
  "dashboard",
  "live-presentations",
  "live-quiz",
  "word-cloud",
  "live-draw",
  "mascot-racer",
] as const;

type ScreenshotModule = (typeof SCREENSHOT_MODULES)[number];

function parseModuleArg(argv: string[]): ScreenshotModule | null {
  for (const arg of argv) {
    if (arg.startsWith("--module=")) {
      const value = arg.slice("--module=".length);
      if ((SCREENSHOT_MODULES as readonly string[]).includes(value)) {
        return value as ScreenshotModule;
      }
      throw new Error(
        `Unknown --module="${value}". Expected one of: ${SCREENSHOT_MODULES.join(", ")}`,
      );
    }
  }
  return null;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function main(): void {
  const onlyModule = parseModuleArg(process.argv.slice(2));
  const targets: readonly ScreenshotModule[] = onlyModule
    ? [onlyModule]
    : SCREENSHOT_MODULES;

  fs.mkdirSync(DOCS_DEMO_DIR, { recursive: true });

  let convertedCount = 0;

  for (const moduleName of targets) {
    const inputPath = path.join(SCREENSHOTS_DIR, `${moduleName}.png`);
    const outputPath = path.join(DOCS_DEMO_DIR, `${moduleName}.webp`);

    if (!fs.existsSync(inputPath)) {
      if (onlyModule) {
        throw new Error(`Screenshot source not found: ${inputPath}`);
      }
      console.warn(`[screenshots] Skipping missing source: ${inputPath}`);
      continue;
    }

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        "scale='min(1600,iw)':-2:flags=lanczos",
        "-c:v",
        "libwebp",
        "-quality",
        "88",
        "-compression_level",
        "6",
        outputPath,
      ],
      { stdio: "pipe" },
    );

    const inSize = fs.statSync(inputPath).size;
    const outSize = fs.statSync(outputPath).size;
    convertedCount += 1;

    console.log(
      `[screenshots] ${moduleName}.webp ready (${formatKb(inSize)} PNG -> ${formatKb(outSize)} WebP)`,
    );
  }

  if (convertedCount === 0) {
    throw new Error(
      `No screenshots were converted. Expected PNG files in ${SCREENSHOTS_DIR}.`,
    );
  }

  console.log(
    `[screenshots] Converted ${convertedCount} screenshot(s) to ${path.relative(REPO_ROOT, DOCS_DEMO_DIR)}/`,
  );
}

main();
