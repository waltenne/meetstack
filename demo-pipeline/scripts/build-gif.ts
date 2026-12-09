import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { RECORDINGS_DIR, probeDuration } from "./capture-utils.js";
import { DEMO_ROOT, REPO_ROOT } from "./server-manager.js";

const TMP_DIR = path.join(DEMO_ROOT, "tmp");
const DOCS_DEMO_DIR = path.join(REPO_ROOT, "docs/assets/demo");
const OUTPUT_GIF = path.join(DOCS_DEMO_DIR, "meetstack-demo.gif");
const MAX_GIF_BYTES = 5 * 1024 * 1024;

interface HighlightSegmentSpec {
  id: string;
  filename: string;
  targetDurationSec: number;
  /** Strategy for choosing the best highlight window inside the source clip. */
  anchor: "start" | "middle" | "late" | "end";
}

const HIGHLIGHT_SEGMENTS: readonly HighlightSegmentSpec[] = [
  {
    id: "dashboard",
    filename: "dashboard-desktop.mp4",
    targetDurationSec: 2.0,
    anchor: "start",
  },
  {
    id: "live-presentations",
    filename: "live-presentations-stage.mp4",
    targetDurationSec: 2.8,
    anchor: "middle",
  },
  {
    id: "live-quiz",
    filename: "live-quiz-stage.mp4",
    targetDurationSec: 3.0,
    anchor: "late",
  },
  {
    id: "word-cloud",
    filename: "word-cloud-stage.mp4",
    targetDurationSec: 2.5,
    anchor: "middle",
  },
  {
    id: "live-draw",
    filename: "live-draw-stage.mp4",
    targetDurationSec: 2.5,
    anchor: "end",
  },
  {
    id: "mascot-racer",
    filename: "mascot-racer-stage.mp4",
    targetDurationSec: 3.5,
    anchor: "end",
  },
];

interface GifEncodingProfile {
  width: number;
  height: number;
  fps: number;
  maxColors: number;
}

const ENCODING_PROFILES: readonly GifEncodingProfile[] = [
  { width: 960, height: 540, fps: 12, maxColors: 128 },
  { width: 800, height: 450, fps: 12, maxColors: 112 },
  { width: 800, height: 450, fps: 10, maxColors: 96 },
  { width: 720, height: 405, fps: 10, maxColors: 80 },
  { width: 640, height: 360, fps: 9, maxColors: 64 },
];

function computeHighlightWindow(
  clipDuration: number,
  targetDuration: number,
  anchor: HighlightSegmentSpec["anchor"],
): { startSec: number; durationSec: number } {
  const durationSec = Math.min(targetDuration, Math.max(0.5, clipDuration));
  const maxStart = Math.max(0, clipDuration - durationSec);

  let startSec = 0;
  switch (anchor) {
    case "start":
      startSec = Math.min(0.2, maxStart);
      break;
    case "middle":
      startSec = maxStart * 0.45;
      break;
    case "late":
      startSec = maxStart * 0.65;
      break;
    case "end":
      startSec = Math.max(0, maxStart - 0.15);
      break;
  }

  return {
    startSec: Number(startSec.toFixed(3)),
    durationSec: Number(durationSec.toFixed(3)),
  };
}

function buildMontageMp4(): { montagePath: string; totalDurationSec: number } {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const segmentDir = path.join(TMP_DIR, "gif-segments");
  fs.mkdirSync(segmentDir, { recursive: true });

  const concatLines: string[] = [];
  let totalDurationSec = 0;

  for (const spec of HIGHLIGHT_SEGMENTS) {
    const srcPath = path.join(RECORDINGS_DIR, spec.filename);
    if (!fs.existsSync(srcPath)) {
      throw new Error(
        `Required recording clip missing for GIF montage: ${srcPath}. Run the capture step first.`,
      );
    }

    const clipDuration = probeDuration(srcPath);
    const { startSec, durationSec } = computeHighlightWindow(
      clipDuration,
      spec.targetDurationSec,
      spec.anchor,
    );

    const outSegment = path.join(segmentDir, `${spec.id}.mp4`);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        String(startSec),
        "-t",
        String(durationSec),
        "-i",
        srcPath,
        "-vf",
        "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=#111513,setsar=1,fps=30",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-an",
        outSegment,
      ],
      { stdio: "pipe" },
    );

    concatLines.push(`file '${outSegment.replace(/'/g, "'\\''")}'`);
    totalDurationSec += durationSec;
    console.log(
      `[gif] Segment ${spec.id}: start=${startSec.toFixed(2)}s, dur=${durationSec.toFixed(2)}s (source=${clipDuration.toFixed(2)}s)`,
    );
  }

  const concatListPath = path.join(segmentDir, "concat.txt");
  fs.writeFileSync(concatListPath, concatLines.join("\n") + "\n", "utf8");

  const montagePath = path.join(TMP_DIR, "gif-montage.mp4");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-c",
      "copy",
      montagePath,
    ],
    { stdio: "pipe" },
  );

  return { montagePath, totalDurationSec };
}

function encodeGifWithProfile(
  montagePath: string,
  palettePath: string,
  outputPath: string,
  profile: GifEncodingProfile,
): number {
  const scaleFilter = `fps=${profile.fps},scale=${profile.width}:${profile.height}:flags=lanczos`;

  // Pass 1: Generate optimized diff palette
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      montagePath,
      "-vf",
      `${scaleFilter},palettegen=max_colors=${profile.maxColors}:stats_mode=diff`,
      palettePath,
    ],
    { stdio: "pipe" },
  );

  // Pass 2: Encode GIF using Bayer dithering & rectangle diff mode
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      montagePath,
      "-i",
      palettePath,
      "-lavfi",
      `${scaleFilter} [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`,
      "-loop",
      "0",
      outputPath,
    ],
    { stdio: "pipe" },
  );

  return fs.statSync(outputPath).size;
}

function main(): void {
  fs.mkdirSync(DOCS_DEMO_DIR, { recursive: true });

  console.log("[gif] Assembling 6-module highlight montage...");
  const { montagePath, totalDurationSec } = buildMontageMp4();
  const palettePath = path.join(TMP_DIR, "gif-palette.png");

  let selectedProfile: GifEncodingProfile | null = null;
  let finalBytes = 0;

  for (const profile of ENCODING_PROFILES) {
    console.log(
      `[gif] Encoding 2-pass GIF at ${profile.width}x${profile.height} @ ${profile.fps}fps (${profile.maxColors} colors)...`,
    );
    finalBytes = encodeGifWithProfile(
      montagePath,
      palettePath,
      OUTPUT_GIF,
      profile,
    );
    selectedProfile = profile;
    const sizeMb = finalBytes / (1024 * 1024);

    if (finalBytes <= MAX_GIF_BYTES) {
      console.log(
        `[gif] Size target met: ${sizeMb.toFixed(2)} MB (<= 5.00 MB)`,
      );
      break;
    }

    console.log(
      `[gif] Output was ${sizeMb.toFixed(2)} MB (> 5.00 MB); retrying with leaner profile...`,
    );
  }

  const finalMb = (finalBytes / (1024 * 1024)).toFixed(2);
  const resLabel = selectedProfile
    ? `${selectedProfile.width}x${selectedProfile.height} @ ${selectedProfile.fps}fps`
    : "unknown";

  console.log(
    `[gif] Done: ${path.relative(REPO_ROOT, OUTPUT_GIF)} | duration=${totalDurationSec.toFixed(1)}s | resolution=${resLabel} | size=${finalMb} MB`,
  );
}

main();
