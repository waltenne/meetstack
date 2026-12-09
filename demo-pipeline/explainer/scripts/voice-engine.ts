import crypto from "node:crypto";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  EXPLAINER_SCRIPTS,
  type ExplainerLocale,
  type ExplainerLocaleConfig,
  type ExplainerSceneId,
  type ExplainerSceneScript,
} from "../config/scripts.js";

const execFileAsync = promisify(execFile);

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const EXPLAINER_DIR = path.resolve(SCRIPT_DIR, "..");
export const DEMO_ROOT = path.resolve(EXPLAINER_DIR, "..");
export const TMP_EXPLAINER_DIR = path.join(DEMO_ROOT, "tmp", "explainer");
export const VOICE_CACHE_DIR = path.join(TMP_EXPLAINER_DIR, "voice-cache");
export const SAMPLES_DIR = path.join(TMP_EXPLAINER_DIR, "samples");
export const MANUAL_VOICE_DIR = path.join(EXPLAINER_DIR, "voice-manual");

export const EXPLAINER_FPS = 30;
export const TARGET_SAMPLE_RATE = 48000;
export const TARGET_CHANNELS = 2;

export type VoiceProviderName =
  "edge-tts" | "manual" | "local-piper" | "external-openai";

export interface VoiceSynthesisInput {
  locale: ExplainerLocale;
  sceneId: string;
  text: string;
  voice: string;
  rate: string;
  pitch: string;
  outputWavPath: string;
}

export interface VoiceProvider {
  readonly name: VoiceProviderName;
  synthesize(input: VoiceSynthesisInput): Promise<void>;
}

export interface VoiceManifestScene {
  id: ExplainerSceneId;
  order: number;
  label: string;
  badge: string;
  headline: string;
  subline?: string;
  narration: string;
  subtitleChunks: string[];
  accent: ExplainerSceneScript["accent"];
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
  sfxCues: ExplainerSceneScript["sfxCues"];
}

export interface VoiceManifest {
  locale: ExplainerLocale;
  provider: VoiceProviderName;
  voice: string;
  fps: number;
  totalDurationSec: number;
  totalFrames: number;
  generatedAt: string;
  scenes: VoiceManifestScene[];
}

interface CliOptions {
  locales: ExplainerLocale[];
  sceneFilter: ExplainerSceneId | "all";
  provider: VoiceProviderName;
  voiceOverride?: string;
  samples: boolean;
}

const VALID_LOCALES: readonly ExplainerLocale[] = ["pt-BR", "en-US"];
const VALID_PROVIDERS: readonly VoiceProviderName[] = [
  "edge-tts",
  "manual",
  "local-piper",
  "external-openai",
];

function ensureDir(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
}

function roundSec(value: number): number {
  return Number(value.toFixed(6));
}

export function applyPronunciationMap(
  text: string,
  pronunciationMap: Array<[RegExp, string]>,
): string {
  let result = text;
  for (const [pattern, replacement] of pronunciationMap) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export async function probeAudioDurationSec(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath,
  ]);
  const parsed = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(
      `Failed to probe valid audio duration for ${filePath} (raw: "${stdout.trim()}")`,
    );
  }
  return parsed;
}

async function convertToStandardWav(
  inputPath: string,
  outputWavPath: string,
  trimSilence = true,
): Promise<void> {
  ensureDir(path.dirname(outputWavPath));

  const trimFilter =
    "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse";

  const baseArgs = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    inputPath,
  ];

  if (trimSilence) {
    await execFileAsync("ffmpeg", [
      ...baseArgs,
      "-af",
      trimFilter,
      "-ar",
      String(TARGET_SAMPLE_RATE),
      "-ac",
      String(TARGET_CHANNELS),
      "-c:a",
      "pcm_s16le",
      outputWavPath,
    ]);

    // Safety check: if aggressive silence removal ever leaves an empty clip, retry raw conversion.
    try {
      const duration = await probeAudioDurationSec(outputWavPath);
      if (duration >= 0.1) {
        return;
      }
    } catch {
      // Fall through to raw conversion without silence trimming.
    }
  }

  await execFileAsync("ffmpeg", [
    ...baseArgs,
    "-ar",
    String(TARGET_SAMPLE_RATE),
    "-ac",
    String(TARGET_CHANNELS),
    "-c:a",
    "pcm_s16le",
    outputWavPath,
  ]);
}

function resolveEdgeTtsBinary(): string {
  const venvBin = path.join(DEMO_ROOT, ".venv", "bin", "edge-tts");
  if (fs.existsSync(venvBin)) {
    return venvBin;
  }
  return "edge-tts";
}

class EdgeTtsVoiceProvider implements VoiceProvider {
  readonly name: VoiceProviderName = "edge-tts";

  async synthesize(input: VoiceSynthesisInput): Promise<void> {
    const edgeTtsBin = resolveEdgeTtsBinary();
    const tempMp3 = `${input.outputWavPath}.edge-tmp-${process.pid}-${Date.now()}.mp3`;
    ensureDir(path.dirname(input.outputWavPath));

    try {
      await execFileAsync(
        edgeTtsBin,
        [
          `--voice=${input.voice}`,
          `--rate=${input.rate}`,
          `--pitch=${input.pitch}`,
          `--text=${input.text}`,
          `--write-media=${tempMp3}`,
        ],
        { maxBuffer: 10 * 1024 * 1024 },
      );

      await convertToStandardWav(tempMp3, input.outputWavPath, true);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw new Error(
        `[edge-tts] Failed to synthesize ${input.locale}/${input.sceneId} with voice "${input.voice}": ${msg}`,
        { cause: error },
      );
    } finally {
      if (fs.existsSync(tempMp3)) {
        fs.rmSync(tempMp3, { force: true });
      }
    }
  }
}

function findManualVoiceFile(
  locale: ExplainerLocale,
  sceneId: string,
): string | null {
  const extensions = ["wav", "mp3", "m4a"];
  for (const ext of extensions) {
    const candidate = path.join(MANUAL_VOICE_DIR, locale, `${sceneId}.${ext}`);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

class ManualVoiceProvider implements VoiceProvider {
  readonly name: VoiceProviderName = "manual";

  async synthesize(input: VoiceSynthesisInput): Promise<void> {
    const sourceFile = findManualVoiceFile(input.locale, input.sceneId);
    if (!sourceFile) {
      const expectedDir = path.join(MANUAL_VOICE_DIR, input.locale);
      throw new Error(
        `[manual] Human-recorded voice file not found for ${input.locale}/${input.sceneId}. Expected one of: ${expectedDir}/${input.sceneId}.{wav,mp3,m4a}`,
      );
    }
    await convertToStandardWav(sourceFile, input.outputWavPath, true);
  }
}

class LocalPiperVoiceProvider implements VoiceProvider {
  readonly name: VoiceProviderName = "local-piper";

  async synthesize(input: VoiceSynthesisInput): Promise<void> {
    const piperBin = process.env.PIPER_BIN || "piper";
    const modelPath =
      process.env.PIPER_MODEL ||
      (input.voice.endsWith(".onnx") ? input.voice : "");

    try {
      await execFileAsync(piperBin, ["--help"]);
    } catch {
      throw new Error(
        `[local-piper] "piper" binary not found (checked "${piperBin}"). Install piper-tts or set PIPER_BIN=/path/to/piper, or use --provider=edge-tts.`,
      );
    }

    if (!modelPath || !fs.existsSync(modelPath)) {
      throw new Error(
        `[local-piper] Missing Piper ONNX voice model. Pass --voice=/path/to/model.onnx or set PIPER_MODEL=/path/to/model.onnx.`,
      );
    }

    const tempWav = `${input.outputWavPath}.piper-tmp-${process.pid}-${Date.now()}.wav`;
    ensureDir(path.dirname(input.outputWavPath));

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          piperBin,
          ["--model", modelPath, "--output_file", tempWav],
          { stdio: ["pipe", "pipe", "pipe"] },
        );

        let stderr = "";
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });
        child.on("error", (err) => reject(err));
        child.on("close", (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(
              new Error(
                `piper exited with code ${code ?? -1}: ${stderr.trim()}`,
              ),
            );
          }
        });

        child.stdin.write(`${input.text}\n`, "utf8");
        child.stdin.end();
      });

      await convertToStandardWav(tempWav, input.outputWavPath, true);
    } finally {
      if (fs.existsSync(tempWav)) {
        fs.rmSync(tempWav, { force: true });
      }
    }
  }
}

class ExternalOpenAIVoiceProvider implements VoiceProvider {
  readonly name: VoiceProviderName = "external-openai";

  async synthesize(input: VoiceSynthesisInput): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        `[external-openai] Optional provider requires OPENAI_API_KEY in the environment. Use --provider=edge-tts (default) for zero-key synthesis.`,
      );
    }

    const model = process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts";
    const openAiVoices = new Set([
      "alloy",
      "ash",
      "ballad",
      "coral",
      "echo",
      "fable",
      "nova",
      "onyx",
      "sage",
      "shimmer",
      "verse",
    ]);
    const voice = openAiVoices.has(input.voice) ? input.voice : "alloy";

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        voice,
        input: input.text,
        response_format: "wav",
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `[external-openai] API returned HTTP ${response.status}: ${errorText}`,
      );
    }

    const tempWav = `${input.outputWavPath}.openai-tmp-${process.pid}-${Date.now()}.wav`;
    ensureDir(path.dirname(input.outputWavPath));

    try {
      const arrayBuffer = await response.arrayBuffer();
      fs.writeFileSync(tempWav, Buffer.from(arrayBuffer));
      await convertToStandardWav(tempWav, input.outputWavPath, true);
    } finally {
      if (fs.existsSync(tempWav)) {
        fs.rmSync(tempWav, { force: true });
      }
    }
  }
}

export function createVoiceProvider(name: VoiceProviderName): VoiceProvider {
  switch (name) {
    case "edge-tts":
      return new EdgeTtsVoiceProvider();
    case "manual":
      return new ManualVoiceProvider();
    case "local-piper":
      return new LocalPiperVoiceProvider();
    case "external-openai":
      return new ExternalOpenAIVoiceProvider();
  }
}

function computeCacheHash(payload: {
  provider: VoiceProviderName;
  locale: ExplainerLocale;
  voice: string;
  rate: string;
  pitch: string;
  synthText: string;
  manualSourceDigest?: string;
}): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

async function synthesizeWithCache(params: {
  provider: VoiceProvider;
  locale: ExplainerLocale;
  sceneId: string;
  voice: string;
  rate: string;
  pitch: string;
  synthText: string;
  destinationWavPath: string;
}): Promise<{ cacheHit: boolean; cachePath: string }> {
  ensureDir(VOICE_CACHE_DIR);
  ensureDir(path.dirname(params.destinationWavPath));

  let manualSourceDigest: string | undefined;
  if (params.provider.name === "manual") {
    const manualFile = findManualVoiceFile(params.locale, params.sceneId);
    if (manualFile) {
      manualSourceDigest = computeFileSha256(manualFile);
    }
  }

  const hash = computeCacheHash({
    provider: params.provider.name,
    locale: params.locale,
    voice: params.voice,
    rate: params.rate,
    pitch: params.pitch,
    synthText: params.synthText,
    ...(manualSourceDigest ? { manualSourceDigest } : {}),
  });

  const cachePath = path.join(VOICE_CACHE_DIR, `${hash}.wav`);
  let cacheHit = false;

  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 44) {
    cacheHit = true;
  } else {
    await params.provider.synthesize({
      locale: params.locale,
      sceneId: params.sceneId,
      text: params.synthText,
      voice: params.voice,
      rate: params.rate,
      pitch: params.pitch,
      outputWavPath: cachePath,
    });
  }

  fs.copyFileSync(cachePath, params.destinationWavPath);
  return { cacheHit, cachePath };
}

async function generateSamplesForLocale(
  config: ExplainerLocaleConfig,
  provider: VoiceProvider,
  voiceOverride?: string,
): Promise<void> {
  const localeSamplesDir = path.join(SAMPLES_DIR, config.locale);
  ensureDir(localeSamplesDir);

  const sampleScene =
    config.scenes.find((s) => s.id === "s02_brand") ?? config.scenes[0];
  const synthText = applyPronunciationMap(
    sampleScene.narration,
    config.pronunciationMap,
  );
  const voices = voiceOverride ? [voiceOverride] : config.candidateVoices;

  console.log(
    `[voice-engine] Generating ${voices.length} candidate sample(s) for ${config.locale} using ${provider.name}...`,
  );

  for (const voice of voices) {
    const safeVoiceName = voice.replace(/[^a-zA-Z0-9._-]/g, "_");
    const sampleWavPath = path.join(localeSamplesDir, `${safeVoiceName}.wav`);
    const { cacheHit } = await synthesizeWithCache({
      provider,
      locale: config.locale,
      sceneId: sampleScene.id,
      voice,
      rate: config.voiceRate,
      pitch: config.voicePitch,
      synthText,
      destinationWavPath: sampleWavPath,
    });
    const durationSec = await probeAudioDurationSec(sampleWavPath);
    console.log(
      `  - ${voice}: ${durationSec.toFixed(2)}s (${cacheHit ? "cache" : "synthesized"}) -> ${path.relative(DEMO_ROOT, sampleWavPath)}`,
    );
  }
}

async function buildLocaleVoiceTimeline(
  config: ExplainerLocaleConfig,
  provider: VoiceProvider,
  sceneFilter: ExplainerSceneId | "all",
  voiceOverride?: string,
): Promise<VoiceManifest> {
  const voice = voiceOverride || config.defaultVoice;
  const localeDir = path.join(TMP_EXPLAINER_DIR, config.locale);
  const voiceDir = path.join(localeDir, "voice");
  ensureDir(voiceDir);

  console.log(
    `[voice-engine] Building voice timeline for ${config.locale} (provider=${provider.name}, voice=${voice}, scene=${sceneFilter})`,
  );

  const manifestScenes: VoiceManifestScene[] = [];
  let currentFrame = 0;

  for (const scene of config.scenes) {
    const sceneWavPath = path.join(voiceDir, `${scene.id}.wav`);
    const shouldSynthesize =
      sceneFilter === "all" ||
      sceneFilter === scene.id ||
      !fs.existsSync(sceneWavPath);

    let statusLabel = "existing";
    if (shouldSynthesize) {
      const synthText = applyPronunciationMap(
        scene.narration,
        config.pronunciationMap,
      );
      const { cacheHit } = await synthesizeWithCache({
        provider,
        locale: config.locale,
        sceneId: scene.id,
        voice,
        rate: config.voiceRate,
        pitch: config.voicePitch,
        synthText,
        destinationWavPath: sceneWavPath,
      });
      statusLabel = cacheHit ? "cache" : "synthesized";
    }

    const voiceDurationSec = roundSec(
      await probeAudioDurationSec(sceneWavPath),
    );
    const rawDurationSec = Math.max(
      scene.minDurationSec,
      scene.leadInSec + voiceDurationSec + scene.tailOutSec,
    );
    const durationFrames = Math.round(rawDurationSec * EXPLAINER_FPS);
    const durationSec = roundSec(durationFrames / EXPLAINER_FPS);
    const startFrame = currentFrame;
    const startSec = roundSec(startFrame / EXPLAINER_FPS);
    const endFrame = startFrame + durationFrames;
    const endSec = roundSec(endFrame / EXPLAINER_FPS);
    const voiceStartSec = roundSec(startSec + scene.leadInSec);

    currentFrame = endFrame;

    const relativeVoiceFile = path
      .relative(DEMO_ROOT, sceneWavPath)
      .split(path.sep)
      .join("/");

    manifestScenes.push({
      id: scene.id,
      order: scene.order,
      label: scene.label,
      badge: scene.badge,
      headline: scene.headline,
      ...(scene.subline ? { subline: scene.subline } : {}),
      narration: scene.narration,
      subtitleChunks: scene.subtitleChunks,
      accent: scene.accent,
      startSec,
      endSec,
      durationSec,
      startFrame,
      durationFrames,
      voiceStartSec,
      voiceDurationSec,
      voiceFile: relativeVoiceFile,
      ...(scene.desktopClip ? { desktopClip: scene.desktopClip } : {}),
      ...(scene.stageClip ? { stageClip: scene.stageClip } : {}),
      ...(scene.mobileClip ? { mobileClip: scene.mobileClip } : {}),
      sfxCues: scene.sfxCues,
    });

    console.log(
      `  [${String(scene.order).padStart(2, "0")}] ${scene.id.padEnd(18)} voice=${voiceDurationSec.toFixed(2)}s  scene=${durationSec.toFixed(2)}s (${durationFrames}f)  [${startSec.toFixed(2)}s -> ${endSec.toFixed(2)}s] (${statusLabel})`,
    );
  }

  const totalFrames = currentFrame;
  const totalDurationSec = roundSec(totalFrames / EXPLAINER_FPS);

  const manifest: VoiceManifest = {
    locale: config.locale,
    provider: provider.name,
    voice,
    fps: EXPLAINER_FPS,
    totalDurationSec,
    totalFrames,
    generatedAt: new Date().toISOString(),
    scenes: manifestScenes,
  };

  const manifestPath = path.join(localeDir, "voice-manifest.json");
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  console.log(
    `[voice-engine] Saved ${path.relative(DEMO_ROOT, manifestPath)} (total=${totalDurationSec.toFixed(2)}s / ${totalFrames} frames)`,
  );

  return manifest;
}

function parseCliArgs(argv: string[]): CliOptions {
  let localeArg = "all";
  let sceneArg = "all";
  let providerArg = "edge-tts";
  let voiceOverride: string | undefined;
  let samples = false;

  for (const arg of argv) {
    if (arg.startsWith("--locale=")) {
      localeArg = arg.slice("--locale=".length);
    } else if (arg.startsWith("--scene=")) {
      sceneArg = arg.slice("--scene=".length);
    } else if (arg.startsWith("--provider=")) {
      providerArg = arg.slice("--provider=".length);
    } else if (arg.startsWith("--voice=")) {
      voiceOverride = arg.slice("--voice=".length).trim() || undefined;
    } else if (arg === "--samples") {
      samples = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`Usage: tsx explainer/scripts/voice-engine.ts [options]

Options:
  --locale=pt-BR|en-US|all                        Target locale(s) (default: all)
  --scene=<sceneId>|all                           Target scene or all (default: all)
  --provider=edge-tts|manual|local-piper|external-openai
                                                  Voice synthesis provider (default: edge-tts)
  --voice=<name>                                  Override voice name or Piper ONNX path
  --samples                                       Generate candidate voice samples in tmp/explainer/samples/
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  let locales: ExplainerLocale[];
  if (localeArg === "all") {
    locales = [...VALID_LOCALES];
  } else if (VALID_LOCALES.includes(localeArg as ExplainerLocale)) {
    locales = [localeArg as ExplainerLocale];
  } else {
    throw new Error(
      `Invalid --locale="${localeArg}". Expected one of: pt-BR, en-US, all`,
    );
  }

  if (!VALID_PROVIDERS.includes(providerArg as VoiceProviderName)) {
    throw new Error(
      `Invalid --provider="${providerArg}". Expected one of: ${VALID_PROVIDERS.join(", ")}`,
    );
  }

  const validSceneIds = new Set<string>(
    EXPLAINER_SCRIPTS["pt-BR"].scenes.map((s) => s.id),
  );
  if (sceneArg !== "all" && !validSceneIds.has(sceneArg)) {
    throw new Error(
      `Invalid --scene="${sceneArg}". Expected "all" or one of: ${[...validSceneIds].join(", ")}`,
    );
  }

  return {
    locales,
    sceneFilter: sceneArg as ExplainerSceneId | "all",
    provider: providerArg as VoiceProviderName,
    voiceOverride,
    samples,
  };
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const provider = createVoiceProvider(options.provider);

  for (const locale of options.locales) {
    const config = EXPLAINER_SCRIPTS[locale];
    if (options.samples) {
      await generateSamplesForLocale(config, provider, options.voiceOverride);
    } else {
      await buildLocaleVoiceTimeline(
        config,
        provider,
        options.sceneFilter,
        options.voiceOverride,
      );
    }
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[voice-engine] ERROR: ${message}`);
    process.exit(1);
  });
}
