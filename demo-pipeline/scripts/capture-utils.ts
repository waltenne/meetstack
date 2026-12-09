import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { DemoLocale } from "../config/demo-data.js";
import { DEMO_ROOT } from "./server-manager.js";

export const RAW_VIDEO_DIR = path.join(DEMO_ROOT, "tmp/raw-videos");
export const RECORDINGS_DIR = path.join(DEMO_ROOT, "tmp/recordings");
export const SCREENSHOTS_DIR = path.join(DEMO_ROOT, "tmp/screenshots");
export const LOGS_DIR = path.join(DEMO_ROOT, "tmp/logs");

export const DESKTOP_VIEWPORT = { width: 1920, height: 1080 };
export const MOBILE_VIEWPORT = { width: 390, height: 844 };

export interface SceneManifestEntry {
  module: string;
  desktopFile?: string;
  stageFile?: string;
  mobileFile?: string;
  screenshotFile: string;
  durationSec: number;
  recordedAt: string;
}

export interface DemoManifest {
  locale: DemoLocale;
  fps: number;
  updatedAt: string;
  scenes: Record<string, SceneManifestEntry>;
}

export function ensureDirs(): void {
  for (const dir of [
    RAW_VIDEO_DIR,
    RECORDINGS_DIR,
    SCREENSHOTS_DIR,
    LOGS_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readManifest(locale: DemoLocale): DemoManifest {
  const manifestPath = path.join(RECORDINGS_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(manifestPath, "utf8"),
      ) as DemoManifest;
      return { ...parsed, locale };
    } catch {
      // Fallback to fresh manifest
    }
  }
  return {
    locale,
    fps: 30,
    updatedAt: new Date().toISOString(),
    scenes: {},
  };
}

export function writeManifest(manifest: DemoManifest): void {
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(RECORDINGS_DIR, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8",
  );
}

/**
 * Creates a Playwright browser context configured for MeetStack dark mode,
 * chosen locale, and video recording.
 */
export async function createRecordedContext(
  browser: Browser,
  options: {
    baseURL: string;
    locale: DemoLocale;
    viewport: { width: number; height: number };
    recordVideo?: boolean;
    isMobile?: boolean;
    injectCursor?: boolean;
  },
): Promise<BrowserContext> {
  const context = await browser.newContext({
    baseURL: options.baseURL,
    viewport: options.viewport,
    colorScheme: "dark",
    isMobile: options.isMobile ?? false,
    hasTouch: options.isMobile ?? false,
    recordVideo: options.recordVideo
      ? {
          dir: RAW_VIDEO_DIR,
          size: options.viewport,
        }
      : undefined,
  });

  const initScript = `
    (function() {
      var locale = ${JSON.stringify(options.locale)};
      var injectCursor = ${JSON.stringify(options.injectCursor ?? false)};
      try {
        localStorage.setItem("meetstack_user_prefs", JSON.stringify({ language: locale, theme: "dark" }));
        localStorage.setItem("meetstack_language", locale);
        localStorage.setItem("meetstack_theme", "dark");
      } catch (e) {}

      function applyDark() {
        document.documentElement.classList.add("dark");
        document.documentElement.classList.remove("light");
      }
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", applyDark);
      } else {
        applyDark();
      }

      if (injectCursor) {
        function setupCursor() {
          if (document.getElementById("__demo_cursor")) return;
          var el = document.createElement("div");
          el.id = "__demo_cursor";
          el.style.position = "fixed";
          el.style.top = "-40px";
          el.style.left = "-40px";
          el.style.width = "22px";
          el.style.height = "22px";
          el.style.borderRadius = "50%";
          el.style.border = "2.5px solid #A8C5AE";
          el.style.backgroundColor = "rgba(168, 197, 174, 0.22)";
          el.style.boxShadow = "0 0 12px rgba(168, 197, 174, 0.5)";
          el.style.pointerEvents = "none";
          el.style.zIndex = "2147483647";
          el.style.transform = "translate(-50%, -50%)";
          el.style.transition = "width 120ms ease, height 120ms ease, background-color 120ms ease";
          document.body.appendChild(el);

          window.addEventListener("mousemove", function(e) {
            el.style.left = e.clientX + "px";
            el.style.top = e.clientY + "px";
          });
          window.addEventListener("mousedown", function() {
            el.style.width = "16px";
            el.style.height = "16px";
            el.style.backgroundColor = "rgba(168, 197, 174, 0.55)";
          });
          window.addEventListener("mouseup", function() {
            el.style.width = "22px";
            el.style.height = "22px";
            el.style.backgroundColor = "rgba(168, 197, 174, 0.22)";
          });
        }
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", setupCursor);
        } else {
          setupCursor();
        }
      }
    })();
  `;

  await context.addInitScript(initScript);

  return context;
}

export async function smoothMoveAndClick(
  page: Page,
  selectorOrLocator: ReturnType<Page["locator"]>,
  pauseBeforeClickMs = 260,
): Promise<void> {
  const box = await selectorOrLocator.boundingBox();
  if (!box) {
    await selectorOrLocator.click();
    return;
  }
  const targetX = box.x + box.width / 2;
  const targetY = box.y + box.height / 2;
  await page.mouse.move(targetX, targetY, { steps: 18 });
  await page.waitForTimeout(pauseBeforeClickMs);
  await page.mouse.click(targetX, targetY);
}

/**
 * Closes a recorded page/context, then converts and trims the WebM recording
 * into a clean CFR H.264 MP4 clip suitable for Remotion and FFmpeg.
 */
export async function finalizeRecording(
  page: Page,
  context: BrowserContext,
  outputFilename: string,
  options?: { trimStartSec?: number; maxDurationSec?: number; fps?: number },
): Promise<{ filePath: string; durationSec: number }> {
  const video = page.video();
  await context.close();
  if (!video) {
    throw new Error(`No video attached to page for ${outputFilename}`);
  }
  const rawPath = await video.path();
  const outPath = path.join(RECORDINGS_DIR, outputFilename);

  const trimStart = options?.trimStartSec ?? 0;
  const fps = options?.fps ?? 30;
  const args: string[] = ["-y"];
  if (trimStart > 0) {
    args.push("-ss", String(trimStart));
  }
  args.push("-i", rawPath);
  if (options?.maxDurationSec) {
    args.push("-t", String(options.maxDurationSec));
  }
  args.push(
    "-r",
    String(fps),
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "17",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    outPath,
  );

  execFileSync("ffmpeg", args, { stdio: "pipe" });

  const durationSec = probeDuration(outPath);
  return { filePath: outPath, durationSec };
}

export function probeDuration(filePath: string): number {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" },
  ).trim();
  const parsed = Number.parseFloat(out);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function apiJson<T>(
  apiUrl: string,
  endpoint: string,
  init?: {
    method?: string;
    body?: unknown;
    hostToken?: string;
    headers?: Record<string, string>;
  },
): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
    ...(init?.hostToken ? { authorization: `Bearer ${init.hostToken}` } : {}),
    ...(init?.headers ?? {}),
  };

  const res = await fetch(`${apiUrl}${endpoint}`, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `API ${init?.method ?? "GET"} ${endpoint} failed (${res.status}): ${text}`,
    );
  }
  return text ? (JSON.parse(text) as T) : ({} as T);
}
