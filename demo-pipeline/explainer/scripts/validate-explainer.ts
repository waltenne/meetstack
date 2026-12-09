import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { ExplainerLocale } from "../config/scripts.js";
import { DEMO_ROOT, REPO_ROOT } from "../../scripts/server-manager.js";

interface ProbeResult {
  streams: Array<{
    codec_type: string;
    codec_name: string;
    width?: number;
    height?: number;
    pix_fmt?: string;
    r_frame_rate?: string;
    sample_rate?: string;
    channels?: number;
  }>;
  format: {
    duration: string;
    size: string;
  };
}

function ffprobeJson(filePath: string): ProbeResult {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", filePath],
    { encoding: "utf8" },
  );
  return JSON.parse(out) as ProbeResult;
}

function assert(condition: unknown, msg: string): void {
  if (!condition) {
    throw new Error(`VALIDATION FAILED: ${msg}`);
  }
}

function validateLocale(locale: ExplainerLocale): void {
  const artifactsDir = path.join(REPO_ROOT, "artifacts/explainer");
  const thumbsDir = path.join(REPO_ROOT, "docs/assets/explainer");
  const metricsPath = path.join(
    DEMO_ROOT,
    "tmp/explainer",
    locale,
    "audio-metrics.json",
  );

  const mp4 = path.join(artifactsDir, `meetstack-explainer-${locale}.mp4`);
  const subMp4 = path.join(
    artifactsDir,
    `meetstack-explainer-${locale}-subtitled.mp4`,
  );
  const srt = path.join(artifactsDir, `meetstack-explainer-${locale}.srt`);
  const vtt = path.join(artifactsDir, `meetstack-explainer-${locale}.vtt`);
  const thumb = path.join(
    thumbsDir,
    `meetstack-explainer-thumbnail-${locale}.webp`,
  );

  for (const file of [mp4, subMp4, srt, vtt, thumb]) {
    assert(fs.existsSync(file), `Missing artifact: ${file}`);
    assert(fs.statSync(file).size > 0, `Empty artifact: ${file}`);
  }

  for (const videoPath of [mp4, subMp4]) {
    const info = ffprobeJson(videoPath);
    const v = info.streams.find((s) => s.codec_type === "video");
    const a = info.streams.find((s) => s.codec_type === "audio");
    const duration = Number.parseFloat(info.format.duration);
    const mb = (Number.parseInt(info.format.size, 10) / (1024 * 1024)).toFixed(
      2,
    );

    assert(
      v?.codec_name === "h264",
      `${videoPath}: expected h264, got ${v?.codec_name}`,
    );
    assert(
      v?.width === 1920 && v?.height === 1080,
      `${videoPath}: expected 1920x1080`,
    );
    assert(v?.pix_fmt === "yuv420p", `${videoPath}: expected yuv420p`);
    assert(a?.codec_name === "aac", `${videoPath}: expected aac audio`);
    assert(a?.sample_rate === "48000", `${videoPath}: expected 48kHz audio`);
    assert(a?.channels === 2, `${videoPath}: expected stereo audio`);
    assert(
      duration >= 50 && duration <= 95,
      `${videoPath}: unexpected duration ${duration}s`,
    );

    console.log(
      `✓ ${path.basename(videoPath)} | ${v.width}x${v.height} ${v.codec_name}/${v.pix_fmt} @ ${v.r_frame_rate} | ${a.codec_name} ${a.sample_rate}Hz ${a.channels}ch | ${duration.toFixed(2)}s | ${mb} MB`,
    );
  }

  const srtText = fs.readFileSync(srt, "utf8");
  const vttText = fs.readFileSync(vtt, "utf8");
  assert(srtText.includes("-->"), `${srt}: invalid SRT format`);
  assert(vttText.startsWith("WEBVTT"), `${vtt}: invalid WebVTT header`);

  if (fs.existsSync(metricsPath)) {
    const metrics = JSON.parse(fs.readFileSync(metricsPath, "utf8")) as {
      measured?: { input_i?: number; input_tp?: number; input_lra?: number };
      checks?: {
        withinTargetLufs?: boolean;
        truePeakSafe?: boolean;
        noClipping?: boolean;
      };
    };
    const lufs = metrics.measured?.input_i;
    const tp = metrics.measured?.input_tp;
    const lra = metrics.measured?.input_lra;
    const noClipping = metrics.checks?.noClipping;
    console.log(
      `✓ Audio Metrics (${locale}): I=${lufs} LUFS | TP=${tp} dBTP | LRA=${lra} LU | noClipping=${noClipping}`,
    );
    if (typeof tp === "number") {
      assert(tp <= -0.5, `${locale}: true peak too high (${tp} dBTP)`);
    }
    if (typeof noClipping === "boolean") {
      assert(noClipping, `${locale}: audio clipping detected`);
    }
  }
}

function validateShowcasePreserved(): void {
  const showcaseFiles = [
    path.join(REPO_ROOT, "artifacts/demo/meetstack-demo.mp4"),
    path.join(REPO_ROOT, "docs/assets/demo/meetstack-demo.gif"),
    path.join(REPO_ROOT, "docs/assets/demo/meetstack-preview.webp"),
  ];
  for (const f of showcaseFiles) {
    assert(fs.existsSync(f), `Previous Product Showcase asset missing: ${f}`);
  }
  console.log("✓ Previous Product Showcase assets preserved intact.");
}

const args = process.argv.slice(2);
const localeArg =
  args.find((a) => a.startsWith("--locale="))?.slice("--locale=".length) ||
  process.env.EXPLAINER_LOCALE ||
  "all";

const locales: ExplainerLocale[] =
  localeArg === "pt-BR"
    ? ["pt-BR"]
    : localeArg === "en-US"
      ? ["en-US"]
      : ["pt-BR", "en-US"];

for (const locale of locales) {
  validateLocale(locale);
}
validateShowcasePreserved();
console.log("✓ All MeetStack Explainer validation checks PASSED!");
