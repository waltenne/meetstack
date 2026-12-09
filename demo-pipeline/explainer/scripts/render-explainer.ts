import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { EXPLAINER_SCRIPTS, type ExplainerLocale } from "../config/scripts.js";
import type { VoiceManifest } from "./subtitles.js";
import { probeDuration } from "../../scripts/capture-utils.js";
import { DEMO_ROOT, REPO_ROOT } from "../../scripts/server-manager.js";

function parseArgs(): {
  locales: ExplainerLocale[];
  fps: number;
  thumbnailOnly: boolean;
} {
  const args = process.argv.slice(2);
  let localeArg = process.env.EXPLAINER_LOCALE || "all";
  let fps = Number(process.env.EXPLAINER_FPS || 30);
  let thumbnailOnly = false;

  for (const arg of args) {
    if (arg.startsWith("--locale=")) localeArg = arg.slice("--locale=".length);
    if (arg.startsWith("--fps=")) fps = Number(arg.slice("--fps=".length));
    if (arg === "--thumbnail-only") thumbnailOnly = true;
  }

  const locales: ExplainerLocale[] =
    localeArg === "pt-BR"
      ? ["pt-BR"]
      : localeArg === "en-US"
        ? ["en-US"]
        : ["pt-BR", "en-US"];

  return { locales, fps: fps === 60 ? 60 : 30, thumbnailOnly };
}

function syncPublicAssets(locale: ExplainerLocale): {
  mediaPrefix: string;
  audioFile: string;
  clipDurations: Record<string, number>;
  previewImage: string;
} {
  const publicDir = path.join(DEMO_ROOT, "public");
  const localePublicDir = path.join(publicDir, `explainer-${locale}`);
  fs.mkdirSync(localePublicDir, { recursive: true });

  // Official MeetStack logo
  const logoSrc = path.join(
    REPO_ROOT,
    "docs/assets/branding/generated/logo-512.png",
  );
  if (fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(publicDir, "logo-512.png"));
  }

  // Localized video captures
  const recDir = path.join(DEMO_ROOT, "tmp/recordings", locale);
  const fallbackRecDir = path.join(DEMO_ROOT, "tmp/recordings");
  const sourceRecDir = fs.existsSync(recDir) ? recDir : fallbackRecDir;

  const clipDurations: Record<string, number> = {};
  for (const file of fs.readdirSync(sourceRecDir)) {
    if (!file.endsWith(".mp4")) continue;
    const src = path.join(sourceRecDir, file);
    const dst = path.join(localePublicDir, file);
    fs.copyFileSync(src, dst);
    const relKey = `explainer-${locale}/${file}`;
    clipDurations[relKey] = probeDuration(dst);
    clipDurations[file] = clipDurations[relKey]!;
  }

  // Localized dashboard screenshot for thumbnail
  const shotSrc = path.join(
    DEMO_ROOT,
    "tmp/screenshots",
    locale,
    "dashboard.png",
  );
  const fallbackShotSrc = path.join(DEMO_ROOT, "tmp/screenshots/dashboard.png");
  const chosenShot = fs.existsSync(shotSrc) ? shotSrc : fallbackShotSrc;
  const previewImage = `explainer-${locale}/dashboard.png`;
  if (fs.existsSync(chosenShot)) {
    fs.copyFileSync(chosenShot, path.join(localePublicDir, "dashboard.png"));
  }

  // Mastered audio track
  const masterWav = path.join(
    DEMO_ROOT,
    "tmp/explainer",
    locale,
    "master-audio.wav",
  );
  const audioFile = `explainer-${locale}/master-audio.wav`;
  if (fs.existsSync(masterWav)) {
    fs.copyFileSync(masterWav, path.join(localePublicDir, "master-audio.wav"));
  } else {
    throw new Error(
      `Mastered audio not found at ${masterWav}. Run explainer-audio first.`,
    );
  }

  return {
    mediaPrefix: `explainer-${locale}/`,
    audioFile,
    clipDurations,
    previewImage,
  };
}

function renderLocale(
  locale: ExplainerLocale,
  options: { fps: number; thumbnailOnly: boolean },
): void {
  const config = EXPLAINER_SCRIPTS[locale];
  const manifestPath = path.join(
    DEMO_ROOT,
    "tmp/explainer",
    locale,
    "voice-manifest.json",
  );
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Voice manifest missing at ${manifestPath}. Run explainer-voice first.`,
    );
  }

  const voiceManifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  ) as VoiceManifest;

  const { mediaPrefix, audioFile, clipDurations, previewImage } =
    syncPublicAssets(locale);

  const remotionBin = path.join(DEMO_ROOT, "node_modules/.bin/remotion");
  const propsDir = path.join(DEMO_ROOT, "tmp/explainer", locale);
  fs.mkdirSync(propsDir, { recursive: true });

  const artifactsDir = path.join(REPO_ROOT, "artifacts/explainer");
  const docsDemoDir = path.join(REPO_ROOT, "docs/assets/explainer");
  fs.mkdirSync(artifactsDir, { recursive: true });
  fs.mkdirSync(docsDemoDir, { recursive: true });

  // 1. Render localized Thumbnail (<Still>)
  const thumbPropsPath = path.join(propsDir, "thumbnail-props.json");
  fs.writeFileSync(
    thumbPropsPath,
    JSON.stringify(
      {
        locale,
        title: config.title,
        tagline: config.tagline,
        subtitle: config.thumbnailSubtitle,
        pillars: config.pillars,
        previewImage,
      },
      null,
      2,
    ),
    "utf8",
  );

  const thumbPng = path.join(propsDir, `thumbnail-${locale}.png`);
  const thumbWebp = path.join(
    docsDemoDir,
    `meetstack-explainer-thumbnail-${locale}.webp`,
  );

  console.log(
    `[explainer-render] Rendering thumbnail (${locale}, 1280x720)...`,
  );
  execFileSync(
    remotionBin,
    [
      "still",
      "studio/index.ts",
      "MeetStackExplainerThumbnail",
      thumbPng,
      `--props=${thumbPropsPath}`,
      "--image-format=png",
    ],
    { cwd: DEMO_ROOT, stdio: "inherit" },
  );

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      thumbPng,
      "-c:v",
      "libwebp",
      "-quality",
      "88",
      "-compression_level",
      "6",
      thumbWebp,
    ],
    { stdio: "pipe" },
  );
  console.log(
    `[explainer-render] Thumbnail ready: ${path.relative(REPO_ROOT, thumbWebp)}`,
  );

  if (options.thumbnailOnly) return;

  // 2. Render full 1080p Explainer Video with Remotion
  const scaleFactor = options.fps / voiceManifest.fps;
  const scaledScenes = voiceManifest.scenes.map((s) => ({
    id: s.id,
    order: s.order,
    label: s.label,
    badge: s.badge,
    headline: s.headline,
    subline: s.subline,
    accent: s.accent,
    startFrame: Math.round(s.startFrame * scaleFactor),
    durationFrames: Math.round(s.durationFrames * scaleFactor),
    durationSec: s.durationSec,
    desktopClip: s.desktopClip,
    stageClip: s.stageClip,
    mobileClip: s.mobileClip,
  }));

  const totalFrames = scaledScenes.reduce(
    (max, s) => Math.max(max, s.startFrame + s.durationFrames),
    Math.round(voiceManifest.totalFrames * scaleFactor),
  );

  const videoPropsPath = path.join(propsDir, "video-props.json");
  fs.writeFileSync(
    videoPropsPath,
    JSON.stringify(
      {
        locale,
        fps: options.fps,
        totalFrames,
        audioFile,
        mediaPrefix,
        tagline: config.tagline,
        cta: config.cta,
        repoUrl: config.repoUrl,
        pillars: config.pillars,
        scenes: scaledScenes,
        clipDurations,
      },
      null,
      2,
    ),
    "utf8",
  );

  const rawMp4 = path.join(propsDir, `meetstack-explainer-${locale}-raw.mp4`);
  const finalMp4 = path.join(artifactsDir, `meetstack-explainer-${locale}.mp4`);

  console.log(
    `[explainer-render] Rendering MeetStackExplainer (${locale}, ${options.fps}fps, ${totalFrames} frames)...`,
  );
  execFileSync(
    remotionBin,
    [
      "render",
      "studio/index.ts",
      "MeetStackExplainer",
      rawMp4,
      `--props=${videoPropsPath}`,
      "--codec=h264",
      "--pixel-format=yuv420p",
      "--crf=18",
      "--audio-codec=aac",
      "--audio-bitrate=192k",
      "--muted",
    ],
    { cwd: DEMO_ROOT, stdio: "inherit" },
  );

  // Mux exact mastered 48kHz stereo AAC audio + apply +faststart moov optimization
  const masterM4a = path.join(
    DEMO_ROOT,
    "tmp/explainer",
    locale,
    "master-audio.m4a",
  );
  const masterAudioSrc = fs.existsSync(masterM4a)
    ? masterM4a
    : path.join(DEMO_ROOT, "tmp/explainer", locale, "master-audio.wav");

  console.log(
    `[explainer-render] Muxing mastered 48kHz stereo AAC audio & +faststart -> ${path.relative(REPO_ROOT, finalMp4)}`,
  );
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      rawMp4,
      "-i",
      masterAudioSrc,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
      finalMp4,
    ],
    { stdio: "pipe" },
  );

  const dur = probeDuration(finalMp4);
  const mb = (fs.statSync(finalMp4).size / (1024 * 1024)).toFixed(2);
  console.log(
    `[explainer-render] Done (${locale}): ${path.relative(REPO_ROOT, finalMp4)} | ${dur.toFixed(2)}s | ${mb} MB`,
  );
}

const { locales, fps, thumbnailOnly } = parseArgs();
for (const locale of locales) {
  renderLocale(locale, { fps, thumbnailOnly });
}
