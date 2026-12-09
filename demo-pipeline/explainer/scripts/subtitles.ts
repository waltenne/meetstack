import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { ExplainerLocale } from "../config/scripts.js";
import { DEMO_ROOT, REPO_ROOT } from "../../scripts/server-manager.js";

export interface VoiceManifestScene {
  id: string;
  order: number;
  label: string;
  badge: string;
  headline: string;
  subline?: string;
  narration: string;
  subtitleChunks: string[];
  accent: "sage" | "teal" | "terracotta";
  startSec: number;
  endSec: number;
  durationSec: number;
  startFrame: number;
  durationFrames: number;
  voiceStartSec: number;
  voiceDurationSec: number;
  voiceFile: string;
  desktopClip?: string;
  stageClip?: string;
  mobileClip?: string;
}

export interface VoiceManifest {
  locale: ExplainerLocale;
  provider: string;
  voice: string;
  fps: number;
  totalDurationSec: number;
  totalFrames: number;
  generatedAt: string;
  scenes: VoiceManifestScene[];
}

interface SubtitleCue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(",", ".");
}

function buildCues(manifest: VoiceManifest): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  let index = 1;

  for (const scene of manifest.scenes) {
    const chunks =
      scene.subtitleChunks.length > 0
        ? scene.subtitleChunks
        : [scene.narration];
    const totalChars = chunks.reduce(
      (acc, c) => acc + Math.max(1, c.length),
      0,
    );
    let cursor = scene.voiceStartSec;

    for (let i = 0; i < chunks.length; i++) {
      const text = chunks[i]!;
      const weight = Math.max(1, text.length) / totalChars;
      const chunkDur =
        i === chunks.length - 1
          ? Math.max(0.6, scene.voiceStartSec + scene.voiceDurationSec - cursor)
          : Math.max(0.6, scene.voiceDurationSec * weight);

      const startSec = cursor;
      const endSec = Math.min(scene.endSec - 0.05, cursor + chunkDur);

      cues.push({
        index: index++,
        startSec,
        endSec: Math.max(startSec + 0.4, endSec),
        text,
      });
      cursor = endSec;
    }
  }

  return cues;
}

export function generateSubtitlesForLocale(
  locale: ExplainerLocale,
  options?: { burnVideo?: boolean },
): { srtPath: string; vttPath: string; subtitledMp4Path?: string } {
  const manifestPath = path.join(
    DEMO_ROOT,
    "tmp/explainer",
    locale,
    "voice-manifest.json",
  );
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Voice manifest not found at ${manifestPath}. Run explainer-voice first.`,
    );
  }

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  ) as VoiceManifest;
  const cues = buildCues(manifest);

  const outDir = path.join(REPO_ROOT, "artifacts/explainer");
  fs.mkdirSync(outDir, { recursive: true });

  const srtContent =
    cues
      .map(
        (c) =>
          `${c.index}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.endSec)}\n${c.text}\n`,
      )
      .join("\n") + "\n";

  const vttContent =
    "WEBVTT\n\n" +
    cues
      .map(
        (c) =>
          `${formatVttTime(c.startSec)} --> ${formatVttTime(c.endSec)}\n${c.text}\n`,
      )
      .join("\n") +
    "\n";

  const srtPath = path.join(outDir, `meetstack-explainer-${locale}.srt`);
  const vttPath = path.join(outDir, `meetstack-explainer-${locale}.vtt`);
  fs.writeFileSync(srtPath, srtContent, "utf8");
  fs.writeFileSync(vttPath, vttContent, "utf8");

  console.log(
    `[subtitles] Generated ${cues.length} cues -> ${path.relative(REPO_ROOT, srtPath)} & ${path.relative(REPO_ROOT, vttPath)}`,
  );

  let subtitledMp4Path: string | undefined;
  if (options?.burnVideo) {
    const cleanMp4 = path.join(outDir, `meetstack-explainer-${locale}.mp4`);
    if (fs.existsSync(cleanMp4)) {
      subtitledMp4Path = path.join(
        outDir,
        `meetstack-explainer-${locale}-subtitled.mp4`,
      );
      const escapedSrt = srtPath
        .replace(/\\/g, "\\\\")
        .replace(/:/g, "\\:")
        .replace(/'/g, "\\'");
      const forceStyle =
        "FontName=DejaVu Sans,FontSize=20,PrimaryColour=&H00EEF3F1,OutlineColour=&H00111513,BackColour=&H99111513,BorderStyle=4,Outline=1,Shadow=0,MarginV=34,Alignment=2";

      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-i",
          cleanMp4,
          "-vf",
          `subtitles='${escapedSrt}':force_style='${forceStyle}'`,
          "-c:v",
          "libx264",
          "-preset",
          "medium",
          "-crf",
          "18",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "copy",
          "-movflags",
          "+faststart",
          subtitledMp4Path,
        ],
        { stdio: "pipe" },
      );

      const mb = (fs.statSync(subtitledMp4Path).size / (1024 * 1024)).toFixed(
        2,
      );
      console.log(
        `[subtitles] Burned subtitled MP4 -> ${path.relative(REPO_ROOT, subtitledMp4Path)} (${mb} MB)`,
      );
    }
  }

  return { srtPath, vttPath, subtitledMp4Path };
}

function parseArgs(): { locales: ExplainerLocale[]; burnVideo: boolean } {
  const args = process.argv.slice(2);
  let localeArg = process.env.EXPLAINER_LOCALE || "all";
  let burnVideo = true;

  for (const arg of args) {
    if (arg.startsWith("--locale=")) localeArg = arg.slice("--locale=".length);
    if (arg === "--no-burn") burnVideo = false;
  }

  const locales: ExplainerLocale[] =
    localeArg === "pt-BR"
      ? ["pt-BR"]
      : localeArg === "en-US"
        ? ["en-US"]
        : ["pt-BR", "en-US"];

  return { locales, burnVideo };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { locales, burnVideo } = parseArgs();
  for (const locale of locales) {
    generateSubtitlesForLocale(locale, { burnVideo });
  }
}
