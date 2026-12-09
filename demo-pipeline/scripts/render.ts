import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  RECORDINGS_DIR,
  SCREENSHOTS_DIR,
  probeDuration,
  type DemoManifest,
} from "./capture-utils.js";
import { DEMO_ROOT, REPO_ROOT } from "./server-manager.js";
import type {
  PreviewInputProps,
  ShowcaseInputProps,
  ShowcaseLocale,
} from "../studio/types.js";

const PUBLIC_DIR = path.join(DEMO_ROOT, "public");
const TMP_DIR = path.join(DEMO_ROOT, "tmp");
const ARTIFACTS_DEMO_DIR = path.join(REPO_ROOT, "artifacts/demo");
const DOCS_DEMO_DIR = path.join(REPO_ROOT, "docs/assets/demo");
const LOGO_SOURCE = path.join(
  REPO_ROOT,
  "docs/assets/branding/generated/logo-512.png",
);

interface RenderCliOptions {
  locale: ShowcaseLocale;
  fps: 30 | 60;
  stillOnly: boolean;
}

function parseArgs(argv: string[]): RenderCliOptions {
  let locale: ShowcaseLocale = "en";
  let fps: 30 | 60 = 30;
  let stillOnly = false;

  for (const arg of argv) {
    if (arg.startsWith("--locale=")) {
      const value = arg.slice("--locale=".length);
      if (value === "en" || value === "pt-BR") {
        locale = value;
      } else {
        throw new Error(
          `Unsupported --locale="${value}". Expected "en" or "pt-BR".`,
        );
      }
    } else if (arg.startsWith("--fps=")) {
      const value = Number.parseInt(arg.slice("--fps=".length), 10);
      if (value === 30 || value === 60) {
        fps = value;
      } else {
        throw new Error(`Unsupported --fps="${value}". Expected 30 or 60.`);
      }
    } else if (arg === "--still-only") {
      stillOnly = true;
    }
  }

  return { locale, fps, stillOnly };
}

function readRepoVersion(): string {
  const pkgPath = path.join(REPO_ROOT, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return "v0.1.0";
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      version?: string;
    };
    return pkg.version ? `v${pkg.version}` : "v0.1.0";
  } catch {
    return "v0.1.0";
  }
}

function preparePublicAssets(): {
  availableClips: string[];
  clipDurations: Record<string, number>;
  hasDashboardScreenshot: boolean;
  manifest: DemoManifest | null;
} {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  if (!fs.existsSync(LOGO_SOURCE)) {
    throw new Error(`Official MeetStack logo not found at ${LOGO_SOURCE}`);
  }
  fs.copyFileSync(LOGO_SOURCE, path.join(PUBLIC_DIR, "logo-512.png"));

  let manifest: DemoManifest | null = null;
  const manifestPath = path.join(RECORDINGS_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(
        fs.readFileSync(manifestPath, "utf8"),
      ) as DemoManifest;
    } catch {
      manifest = null;
    }
  }

  const availableClips: string[] = [];
  const clipDurations: Record<string, number> = {};

  if (fs.existsSync(RECORDINGS_DIR)) {
    const entries = fs
      .readdirSync(RECORDINGS_DIR)
      .filter((f) => f.endsWith(".mp4"));
    for (const filename of entries) {
      const src = path.join(RECORDINGS_DIR, filename);
      const dest = path.join(PUBLIC_DIR, filename);
      fs.copyFileSync(src, dest);
      availableClips.push(filename);

      const probed = probeDuration(dest);
      if (probed > 0) {
        clipDurations[filename] = Number(probed.toFixed(3));
      }
    }
  }

  const dashboardScreenshotSrc = path.join(SCREENSHOTS_DIR, "dashboard.png");
  const hasDashboardScreenshot = fs.existsSync(dashboardScreenshotSrc);
  if (hasDashboardScreenshot) {
    fs.copyFileSync(
      dashboardScreenshotSrc,
      path.join(PUBLIC_DIR, "dashboard.png"),
    );
  }

  return { availableClips, clipDurations, hasDashboardScreenshot, manifest };
}

function getRemotionBin(): string {
  const localBin = path.join(DEMO_ROOT, "node_modules/.bin/remotion");
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return "remotion";
}

function formatMb(filePath: string): string {
  const bytes = fs.statSync(filePath).size;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const remotionBin = getRemotionBin();
  const version = readRepoVersion();

  console.log(
    `[render] Preparing assets (locale=${options.locale}, fps=${options.fps}, stillOnly=${options.stillOnly})...`,
  );
  const { availableClips, clipDurations, hasDashboardScreenshot, manifest } =
    preparePublicAssets();

  if (!options.stillOnly && availableClips.length === 0) {
    throw new Error(
      `No recorded MP4 clips found in ${RECORDINGS_DIR}. Run the capture step first or pass --still-only.`,
    );
  }

  const effectiveLocale: ShowcaseLocale =
    options.locale ?? manifest?.locale ?? "en";

  fs.mkdirSync(ARTIFACTS_DEMO_DIR, { recursive: true });
  fs.mkdirSync(DOCS_DEMO_DIR, { recursive: true });

  if (!options.stillOnly) {
    const showcaseProps: ShowcaseInputProps = {
      locale: effectiveLocale,
      fps: options.fps,
      clipDurations,
      availableClips,
    };

    const showcasePropsPath = path.join(TMP_DIR, "showcase-props.json");
    fs.writeFileSync(
      showcasePropsPath,
      JSON.stringify(showcaseProps, null, 2),
      "utf8",
    );

    const rawMp4Path = path.join(TMP_DIR, "meetstack-demo-raw.mp4");
    const finalMp4Path = path.join(ARTIFACTS_DEMO_DIR, "meetstack-demo.mp4");

    console.log(
      `[render] Rendering MeetStackShowcase (${options.fps}fps, 1920x1080)...`,
    );
    execFileSync(
      remotionBin,
      [
        "render",
        "studio/index.ts",
        "MeetStackShowcase",
        rawMp4Path,
        "--codec=h264",
        "--pixel-format=yuv420p",
        "--crf=18",
        `--props=${showcasePropsPath}`,
      ],
      {
        cwd: DEMO_ROOT,
        stdio: "inherit",
      },
    );

    console.log(
      "[render] Applying +faststart moov atom optimization via FFmpeg...",
    );
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        rawMp4Path,
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        finalMp4Path,
      ],
      { stdio: "pipe" },
    );

    const finalDuration = probeDuration(finalMp4Path);
    console.log(
      `[render] Video ready: ${path.relative(REPO_ROOT, finalMp4Path)} (${finalDuration.toFixed(1)}s, ${formatMb(finalMp4Path)})`,
    );
  }

  // Render preview hero thumbnail still
  const previewProps: PreviewInputProps = {
    locale: effectiveLocale,
    hasDashboardScreenshot,
    version,
  };
  const previewPropsPath = path.join(TMP_DIR, "preview-props.json");
  fs.writeFileSync(
    previewPropsPath,
    JSON.stringify(previewProps, null, 2),
    "utf8",
  );

  const previewPngPath = path.join(TMP_DIR, "meetstack-preview.png");
  const previewWebpPath = path.join(DOCS_DEMO_DIR, "meetstack-preview.webp");

  console.log("[render] Rendering MeetStackPreview still (1280x720)...");
  execFileSync(
    remotionBin,
    [
      "still",
      "studio/index.ts",
      "MeetStackPreview",
      previewPngPath,
      `--props=${previewPropsPath}`,
    ],
    {
      cwd: DEMO_ROOT,
      stdio: "inherit",
    },
  );

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      previewPngPath,
      "-c:v",
      "libwebp",
      "-quality",
      "88",
      "-compression_level",
      "6",
      previewWebpPath,
    ],
    { stdio: "pipe" },
  );

  console.log(
    `[render] Preview ready: ${path.relative(REPO_ROOT, previewWebpPath)} (${formatMb(previewWebpPath)})`,
  );
}

main();
