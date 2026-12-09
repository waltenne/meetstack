import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type {
  ExplainerLocale,
  ExplainerSceneId,
  ExplainerSceneScript,
} from "../config/scripts.js";
import {
  DEMO_ROOT,
  TARGET_CHANNELS,
  TARGET_SAMPLE_RATE,
  TMP_EXPLAINER_DIR,
  type VoiceManifest,
  type VoiceManifestScene,
} from "./voice-engine.js";

const execFileAsync = promisify(execFile);

const SFX_DIR = path.join(TMP_EXPLAINER_DIR, "sfx");
const VALID_LOCALES: readonly ExplainerLocale[] = ["pt-BR", "en-US"];

type SfxEffectName = ExplainerSceneScript["sfxCues"][number]["effect"];

const ALL_SFX_EFFECTS: readonly SfxEffectName[] = [
  "brand_reveal",
  "transition",
  "ui_pop",
  "response_tick",
  "countdown",
  "podium_fanfare",
  "raffle_roll",
  "race_start",
  "celebration",
];

interface StereoBuffer {
  left: Float32Array;
  right: Float32Array;
}

interface LoudnormStats {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  output_i?: string;
  output_tp?: string;
  output_lra?: string;
  output_thresh?: string;
  normalization_type?: string;
  target_offset: string;
}

export interface AudioMetricsReport {
  locale: ExplainerLocale;
  generatedAt: string;
  sampleRate: number;
  channels: number;
  durationSec: number;
  targets: {
    integratedLufs: number;
    truePeakDbTp: number;
    loudnessRangeLu: number;
  };
  measured: {
    input_i: number;
    input_tp: number;
    input_lra: number;
    input_thresh: number;
  };
  checks: {
    withinTargetLufs: boolean;
    truePeakSafe: boolean;
    noClipping: boolean;
  };
  stems: {
    voice: string;
    bgm: string;
    sfx: string;
  };
  outputs: {
    masterWav: string;
    masterM4a: string;
  };
}

function ensureDir(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function softClip(sample: number): number {
  if (sample > 0.98) {
    return 0.98 + 0.02 * Math.tanh((sample - 0.98) * 10);
  }
  if (sample < -0.98) {
    return -0.98 + 0.02 * Math.tanh((sample + 0.98) * 10);
  }
  return sample;
}

/** Deterministic PRNG (Mulberry32) so procedural percussion & SFX are reproducible. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStereoBuffer(durationSec: number): StereoBuffer {
  const numSamples = Math.max(1, Math.round(durationSec * TARGET_SAMPLE_RATE));
  return {
    left: new Float32Array(numSamples),
    right: new Float32Array(numSamples),
  };
}

function normalizeStereoBuffer(
  buf: StereoBuffer,
  targetPeakLinear: number,
): void {
  let peak = 0;
  for (let i = 0; i < buf.left.length; i++) {
    const absL = Math.abs(buf.left[i]);
    const absR = Math.abs(buf.right[i]);
    if (absL > peak) peak = absL;
    if (absR > peak) peak = absR;
  }
  if (peak <= 1e-6) return;
  const gain = targetPeakLinear / peak;
  for (let i = 0; i < buf.left.length; i++) {
    buf.left[i] *= gain;
    buf.right[i] *= gain;
  }
}

function writeStereoWav(filePath: string, buf: StereoBuffer): void {
  ensureDir(path.dirname(filePath));
  const numSamples = buf.left.length;
  const bytesPerSample = 2; // 16-bit signed PCM
  const blockAlign = TARGET_CHANNELS * bytesPerSample;
  const byteRate = TARGET_SAMPLE_RATE * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = Buffer.allocUnsafe(44 + dataSize);

  // RIFF header
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");

  // fmt chunk
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  buffer.writeUInt16LE(TARGET_CHANNELS, 22);
  buffer.writeUInt32LE(TARGET_SAMPLE_RATE, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34); // BitsPerSample

  // data chunk
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = clamp(softClip(buf.left[i]), -1, 1);
    const r = clamp(softClip(buf.right[i]), -1, 1);
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buffer);
}

function addTone(
  buf: StereoBuffer,
  startSec: number,
  durationSec: number,
  freqHz: number,
  amp: number,
  options: {
    pan?: number; // -1 (L) to +1 (R)
    attackSec?: number;
    decayRate?: number;
    harmonic2?: number;
    harmonic3?: number;
    freqEndHz?: number;
  } = {},
): void {
  const startIdx = Math.max(0, Math.round(startSec * TARGET_SAMPLE_RATE));
  const length = Math.round(durationSec * TARGET_SAMPLE_RATE);
  const endIdx = Math.min(buf.left.length, startIdx + length);

  const pan = clamp(options.pan ?? 0, -1, 1);
  const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = Math.sin(((pan + 1) * Math.PI) / 4);
  const attackSec = options.attackSec ?? 0.006;
  const decayRate = options.decayRate ?? 6.5;
  const h2 = options.harmonic2 ?? 0;
  const h3 = options.harmonic3 ?? 0;
  const freqEndHz = options.freqEndHz ?? freqHz;

  let phase = 0;
  const twoPiOverSr = (2 * Math.PI) / TARGET_SAMPLE_RATE;

  for (let i = startIdx; i < endIdx; i++) {
    const localSec = (i - startIdx) / TARGET_SAMPLE_RATE;
    const progress = localSec / Math.max(1e-6, durationSec);
    const instFreq = freqHz + (freqEndHz - freqHz) * progress;
    phase += instFreq * twoPiOverSr;

    const attackEnv = attackSec > 0 ? Math.min(1, localSec / attackSec) : 1;
    const releaseEnv = Math.exp(-decayRate * localSec);
    const fadeOutTail =
      progress > 0.85 ? Math.max(0, (1 - progress) / 0.15) : 1;
    const env = attackEnv * releaseEnv * fadeOutTail;

    let sample = Math.sin(phase);
    if (h2 !== 0) sample += h2 * Math.sin(phase * 2);
    if (h3 !== 0) sample += h3 * Math.sin(phase * 3);

    const out = sample * amp * env;
    buf.left[i] += out * gainL;
    buf.right[i] += out * gainR;
  }
}

/** Synthesize a single original procedural SFX buffer (48kHz stereo). */
function synthesizeSfxBuffer(effect: SfxEffectName): StereoBuffer {
  switch (effect) {
    case "brand_reveal": {
      // Warm harmonic shimmer chord swell (Dmaj9)
      const dur = 1.45;
      const buf = createStereoBuffer(dur);
      const notes = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0];
      notes.forEach((freq, idx) => {
        const pan = (idx / (notes.length - 1) - 0.5) * 1.1;
        addTone(buf, 0.02 * idx, dur - 0.02 * idx, freq, 0.13, {
          pan,
          attackSec: 0.24,
          decayRate: 2.1,
          harmonic2: 0.22,
          harmonic3: 0.08,
        });
        // Subtle detuned shimmer twin
        addTone(buf, 0.02 * idx, dur - 0.02 * idx, freq * 1.003, 0.07, {
          pan: -pan * 0.7,
          attackSec: 0.28,
          decayRate: 2.3,
        });
      });
      normalizeStereoBuffer(buf, 0.82);
      return buf;
    }

    case "transition": {
      // Soft filtered air whoosh
      const dur = 0.45;
      const buf = createStereoBuffer(dur);
      const rng = createSeededRng(104729);
      let lpL = 0;
      let lpR = 0;
      let hpPrevL = 0;
      let hpPrevR = 0;
      let hpOutL = 0;
      let hpOutR = 0;

      for (let i = 0; i < buf.left.length; i++) {
        const t = i / TARGET_SAMPLE_RATE;
        const p = t / dur;
        const env = Math.sin(Math.PI * p) * Math.sin(Math.PI * p);
        // Sweep lowpass cutoff from 450 Hz -> 2600 Hz -> 500 Hz
        const cutoff = 450 + 2150 * Math.sin(Math.PI * p);
        const alpha = clamp(
          (2 * Math.PI * cutoff) / (TARGET_SAMPLE_RATE + 2 * Math.PI * cutoff),
          0.01,
          0.75,
        );
        const noiseL = rng() * 2 - 1;
        const noiseR = rng() * 2 - 1;

        lpL += alpha * (noiseL - lpL);
        lpR += alpha * (noiseR - lpR);

        // Gentle high-pass (~220Hz) to keep it airy and non-muddy
        const hpAlpha = 0.972;
        hpOutL = hpAlpha * (hpOutL + lpL - hpPrevL);
        hpOutR = hpAlpha * (hpOutR + lpR - hpPrevR);
        hpPrevL = lpL;
        hpPrevR = lpR;

        const pan = (p - 0.5) * 0.6;
        const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
        const gainR = Math.sin(((pan + 1) * Math.PI) / 4);

        buf.left[i] = hpOutL * env * 0.75 * gainL;
        buf.right[i] = hpOutR * env * 0.75 * gainR;
      }
      normalizeStereoBuffer(buf, 0.68);
      return buf;
    }

    case "ui_pop": {
      // Clean tactile glass click
      const dur = 0.14;
      const buf = createStereoBuffer(dur);
      addTone(buf, 0, 0.08, 1280, 0.45, {
        attackSec: 0.002,
        decayRate: 48,
        freqEndHz: 760,
        harmonic2: 0.18,
      });
      addTone(buf, 0.004, 0.12, 2349.32, 0.22, {
        attackSec: 0.002,
        decayRate: 34,
        pan: 0.15,
      });
      normalizeStereoBuffer(buf, 0.75);
      return buf;
    }

    case "response_tick": {
      // Soft marimba/sine blip
      const dur = 0.18;
      const buf = createStereoBuffer(dur);
      addTone(buf, 0, 0.16, 739.99, 0.5, {
        attackSec: 0.003,
        decayRate: 24,
        harmonic2: 0.1,
        harmonic3: 0.06,
      });
      addTone(buf, 0.015, 0.14, 1108.73, 0.2, {
        attackSec: 0.003,
        decayRate: 28,
        pan: -0.2,
      });
      normalizeStereoBuffer(buf, 0.72);
      return buf;
    }

    case "countdown": {
      // 3 crisp ascending ticks (A4 -> B4 -> D5)
      const dur = 1.15;
      const buf = createStereoBuffer(dur);
      const freqs = [440.0, 493.88, 587.33];
      freqs.forEach((f, idx) => {
        const start = idx * 0.34;
        addTone(buf, start, 0.22, f, 0.48, {
          attackSec: 0.004,
          decayRate: 18,
          harmonic2: 0.2,
          pan: (idx - 1) * 0.2,
        });
      });
      normalizeStereoBuffer(buf, 0.78);
      return buf;
    }

    case "podium_fanfare": {
      // Bright uplifting D major triad arpeggio
      const dur = 1.35;
      const buf = createStereoBuffer(dur);
      const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
      notes.forEach((f, idx) => {
        const start = idx * 0.085;
        addTone(buf, start, dur - start, f, 0.28, {
          attackSec: 0.008,
          decayRate: idx === notes.length - 1 ? 2.6 : 5.5,
          harmonic2: 0.24,
          harmonic3: 0.08,
          pan: (idx / (notes.length - 1) - 0.5) * 0.7,
        });
      });
      normalizeStereoBuffer(buf, 0.84);
      return buf;
    }

    case "raffle_roll": {
      // Accelerating soft marimba/woodblock ticks
      const dur = 1.45;
      const buf = createStereoBuffer(dur);
      let t = 0.02;
      let step = 0.16;
      let tickIdx = 0;
      const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
      while (t < dur - 0.06) {
        const freq = scale[tickIdx % scale.length];
        addTone(buf, t, 0.065, freq, 0.32 + 0.015 * Math.min(tickIdx, 10), {
          attackSec: 0.002,
          decayRate: 52,
          harmonic2: 0.16,
          pan: tickIdx % 2 === 0 ? -0.25 : 0.25,
        });
        t += step;
        step = Math.max(0.042, step * 0.87);
        tickIdx++;
      }
      normalizeStereoBuffer(buf, 0.78);
      return buf;
    }

    case "race_start": {
      // 3-2-1-GO synth tone inspired by Mascot Racer
      const dur = 1.85;
      const buf = createStereoBuffer(dur);
      const beepTimes = [0.0, 0.42, 0.84];
      for (const bt of beepTimes) {
        addTone(buf, bt, 0.2, 440.0, 0.45, {
          attackSec: 0.006,
          decayRate: 11,
          harmonic2: 0.25,
          harmonic3: 0.08,
        });
      }
      // GO chord! (D5 + F#5 + A5 + D6)
      const goNotes = [587.33, 739.99, 880.0, 1174.66];
      goNotes.forEach((f, idx) => {
        addTone(buf, 1.26, 0.56, f, 0.3, {
          attackSec: 0.008,
          decayRate: 4.2,
          harmonic2: 0.22,
          pan: (idx / (goNotes.length - 1) - 0.5) * 0.65,
        });
      });
      normalizeStereoBuffer(buf, 0.85);
      return buf;
    }

    case "celebration": {
      // Sparkling high harmonic chimes (D major pentatonic cascade)
      const dur = 1.5;
      const buf = createStereoBuffer(dur);
      const chimes = [
        { t: 0.0, f: 1174.66, p: -0.5 },
        { t: 0.07, f: 1479.98, p: 0.45 },
        { t: 0.14, f: 1760.0, p: -0.35 },
        { t: 0.22, f: 2349.32, p: 0.35 },
        { t: 0.31, f: 1975.53, p: -0.2 },
        { t: 0.4, f: 2349.32, p: 0.25 },
        { t: 0.5, f: 2959.96, p: 0.0 },
      ];
      for (const c of chimes) {
        addTone(buf, c.t, dur - c.t, c.f, 0.24, {
          attackSec: 0.004,
          decayRate: 4.5,
          harmonic2: 0.14,
          pan: c.p,
        });
      }
      // Warm base sparkle fifth
      addTone(buf, 0.05, 1.35, 587.33, 0.16, {
        attackSec: 0.05,
        decayRate: 2.5,
      });
      addTone(buf, 0.08, 1.3, 880.0, 0.14, {
        attackSec: 0.05,
        decayRate: 2.7,
      });
      normalizeStereoBuffer(buf, 0.8);
      return buf;
    }
  }
}

function generateAllSfxFiles(): Record<SfxEffectName, StereoBuffer> {
  ensureDir(SFX_DIR);
  const buffers = {} as Record<SfxEffectName, StereoBuffer>;
  for (const effect of ALL_SFX_EFFECTS) {
    const buf = synthesizeSfxBuffer(effect);
    buffers[effect] = buf;
    writeStereoWav(path.join(SFX_DIR, `${effect}.wav`), buf);
  }
  return buffers;
}

function buildSfxStem(
  manifest: VoiceManifest,
  sfxLibrary: Record<SfxEffectName, StereoBuffer>,
  outputPath: string,
): void {
  const stem = createStereoBuffer(manifest.totalDurationSec);

  for (const scene of manifest.scenes) {
    for (const cue of scene.sfxCues) {
      const sfxBuf = sfxLibrary[cue.effect];
      const absTimeSec = scene.startSec + cue.offsetSec;
      const startSample = Math.round(absTimeSec * TARGET_SAMPLE_RATE);
      const gain = dbToLinear(cue.gainDb ?? 0);

      for (let i = 0; i < sfxBuf.left.length; i++) {
        const destIdx = startSample + i;
        if (destIdx < 0 || destIdx >= stem.left.length) continue;
        stem.left[destIdx] += sfxBuf.left[i] * gain;
        stem.right[destIdx] += sfxBuf.right[i] * gain;
      }
    }
  }

  writeStereoWav(outputPath, stem);
}

interface SceneEnergyProfile {
  padLevel: number;
  bassLevel: number;
  arpLevel: number;
  arpBrightLevel: number;
  kickLevel: number;
  hatLevel: number;
  filterCutoffHz: number;
  forceResolveChord: boolean;
}

function getSceneEnergyProfile(sceneId: ExplainerSceneId): SceneEnergyProfile {
  switch (sceneId) {
    case "s01_problem":
      return {
        padLevel: 0.65,
        bassLevel: 0.35,
        arpLevel: 0.0,
        arpBrightLevel: 0.0,
        kickLevel: 0.22,
        hatLevel: 0.0,
        filterCutoffHz: 780,
        forceResolveChord: false,
      };
    case "s02_brand":
      return {
        padLevel: 0.85,
        bassLevel: 0.55,
        arpLevel: 0.48,
        arpBrightLevel: 0.08,
        kickLevel: 0.38,
        hatLevel: 0.16,
        filterCutoffHz: 1150,
        forceResolveChord: false,
      };
    case "s03_presentations":
    case "s04_quiz":
    case "s05_wordcloud":
    case "s06_livedraw":
      return {
        padLevel: 0.78,
        bassLevel: 0.65,
        arpLevel: 0.62,
        arpBrightLevel: 0.18,
        kickLevel: 0.52,
        hatLevel: 0.34,
        filterCutoffHz: 1350,
        forceResolveChord: false,
      };
    case "s07_mascotracer":
      return {
        padLevel: 0.85,
        bassLevel: 0.72,
        arpLevel: 0.72,
        arpBrightLevel: 0.55,
        kickLevel: 0.66,
        hatLevel: 0.48,
        filterCutoffHz: 1650,
        forceResolveChord: false,
      };
    case "s08_outro":
      return {
        padLevel: 0.9,
        bassLevel: 0.42,
        arpLevel: 0.22,
        arpBrightLevel: 0.05,
        kickLevel: 0.0,
        hatLevel: 0.0,
        filterCutoffHz: 950,
        forceResolveChord: true,
      };
  }
}

function findSceneAtTime(
  scenes: VoiceManifestScene[],
  timeSec: number,
): VoiceManifestScene {
  for (const scene of scenes) {
    if (timeSec >= scene.startSec && timeSec < scene.endSec) {
      return scene;
    }
  }
  return scenes[scenes.length - 1];
}

/**
 * Synthesizes an original, procedural, royalty-free (MIT / MeetStack Original)
 * uplifting modern SaaS electronic soundtrack in D major / B minor at 108 BPM.
 */
function buildProceduralBgmStem(
  manifest: VoiceManifest,
  outputPath: string,
): void {
  const totalSec = manifest.totalDurationSec;
  const buf = createStereoBuffer(totalSec);
  const numSamples = buf.left.length;

  const bpm = 108;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const sixteenthSec = beatSec / 4;

  // Chord progression: Bm9 -> Gmaj7 -> Dmaj9 -> Aadd9
  const chords = [
    {
      name: "Bm9",
      bass: 123.47, // B2
      pad: [246.94, 293.66, 369.99, 440.0, 554.37], // B3 D4 F#4 A4 C#5
      arp: [246.94, 369.99, 440.0, 554.37, 587.33, 554.37, 440.0, 369.99],
    },
    {
      name: "Gmaj7",
      bass: 98.0, // G2
      pad: [196.0, 246.94, 293.66, 369.99, 493.88], // G3 B3 D4 F#4 B4
      arp: [246.94, 293.66, 369.99, 493.88, 587.33, 493.88, 369.99, 293.66],
    },
    {
      name: "Dmaj9",
      bass: 146.83, // D3
      pad: [220.0, 293.66, 369.99, 440.0, 659.25], // A3 D4 F#4 A4 E5
      arp: [293.66, 369.99, 440.0, 554.37, 659.25, 554.37, 440.0, 369.99],
    },
    {
      name: "Aadd9",
      bass: 110.0, // A2
      pad: [220.0, 277.18, 329.63, 493.88, 659.25], // A3 C#4 E4 B4 E5
      arp: [277.18, 329.63, 440.0, 493.88, 659.25, 493.88, 440.0, 329.63],
    },
  ];
  const resolveChord = chords[2]; // Warm Dmaj9 resolution

  // Continuous oscillator phases for zero-click chord transitions
  const padPhasesL = new Float64Array(5);
  const padPhasesR = new Float64Array(5);
  let bassPhase = 0;

  // Low-pass filter state for warm pad
  let padLpL = 0;
  let padLpR = 0;

  // Smoothed scene envelope parameters
  const initialProfile = getSceneEnergyProfile(manifest.scenes[0].id);
  let padLevel = initialProfile.padLevel;
  let bassLevel = initialProfile.bassLevel;
  let arpLevel = initialProfile.arpLevel;
  let arpBrightLevel = initialProfile.arpBrightLevel;
  let kickLevel = initialProfile.kickLevel;
  let hatLevel = initialProfile.hatLevel;
  let filterCutoff = initialProfile.filterCutoffHz;

  const twoPiOverSr = (2 * Math.PI) / TARGET_SAMPLE_RATE;
  const smoothCoeff = 1 - Math.exp(-1 / (0.35 * TARGET_SAMPLE_RATE));

  // Master gentle high-pass (~42 Hz) to eliminate sub-rumble
  let hpPrevL = 0;
  let hpPrevR = 0;
  let hpOutL = 0;
  let hpOutR = 0;
  const hpAlpha = 0.9945;

  const outroScene = manifest.scenes[manifest.scenes.length - 1];
  const outroFadeStartSec = Math.max(0, totalSec - 2.5);

  // Layer 1: Continuous warm detuned pad + smooth bass
  for (let i = 0; i < numSamples; i++) {
    const t = i / TARGET_SAMPLE_RATE;
    const currentScene = findSceneAtTime(manifest.scenes, t);
    const target = getSceneEnergyProfile(currentScene.id);

    padLevel += (target.padLevel - padLevel) * smoothCoeff;
    bassLevel += (target.bassLevel - bassLevel) * smoothCoeff;
    arpLevel += (target.arpLevel - arpLevel) * smoothCoeff;
    arpBrightLevel += (target.arpBrightLevel - arpBrightLevel) * smoothCoeff;
    kickLevel += (target.kickLevel - kickLevel) * smoothCoeff;
    hatLevel += (target.hatLevel - hatLevel) * smoothCoeff;
    filterCutoff += (target.filterCutoffHz - filterCutoff) * smoothCoeff;

    const barIndex = Math.floor(t / barSec);
    const useResolve =
      target.forceResolveChord && t >= outroScene.startSec + 2.0;
    const chord = useResolve ? resolveChord : chords[barIndex % chords.length];

    // Subtle breathing LFO (0.25 Hz)
    const breath = 0.92 + 0.08 * Math.sin(2 * Math.PI * 0.25 * t);

    let padRawL = 0;
    let padRawR = 0;
    for (let v = 0; v < 5; v++) {
      const f = chord.pad[v];
      padPhasesL[v] += f * 0.9985 * twoPiOverSr;
      padPhasesR[v] += f * 1.0015 * twoPiOverSr;

      // Warm sine + soft 2nd/3rd harmonics (approximates soft triangle/saw pad)
      const sL =
        Math.sin(padPhasesL[v]) +
        0.24 * Math.sin(padPhasesL[v] * 2) +
        0.08 * Math.sin(padPhasesL[v] * 3);
      const sR =
        Math.sin(padPhasesR[v]) +
        0.24 * Math.sin(padPhasesR[v] * 2) +
        0.08 * Math.sin(padPhasesR[v] * 3);

      padRawL += sL;
      padRawR += sR;
    }

    padRawL *= 0.075 * padLevel * breath;
    padRawR *= 0.075 * padLevel * breath;

    const lpAlpha = clamp(
      (2 * Math.PI * filterCutoff) /
        (TARGET_SAMPLE_RATE + 2 * Math.PI * filterCutoff),
      0.01,
      0.5,
    );
    padLpL += lpAlpha * (padRawL - padLpL);
    padLpR += lpAlpha * (padRawR - padLpR);

    // Warm pulsed bass (gentle sidechain-like swell on each beat)
    const beatPhase = (t % beatSec) / beatSec;
    const bassPulse =
      0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, beatPhase * 1.4));
    bassPhase += chord.bass * twoPiOverSr;
    const bassSample =
      (Math.sin(bassPhase) + 0.22 * Math.sin(bassPhase * 2)) *
      0.14 *
      bassLevel *
      bassPulse;

    buf.left[i] = padLpL + bassSample;
    buf.right[i] = padLpR + bassSample;
  }

  // Layer 2: Discrete 16th-note plucky arpeggio, soft pulse kick, and crisp light hi-hat
  const rng = createSeededRng(20260409);
  const totalSixteenths = Math.floor(totalSec / sixteenthSec);

  for (let step = 0; step < totalSixteenths; step++) {
    const stepTime = step * sixteenthSec;
    if (stepTime >= totalSec - 1.8) break; // Leave clean tail for outro fade

    const scene = findSceneAtTime(manifest.scenes, stepTime);
    const profile = getSceneEnergyProfile(scene.id);
    const barIndex = Math.floor(stepTime / barSec);
    const stepInBar = step % 16;
    const useResolve =
      profile.forceResolveChord && stepTime >= outroScene.startSec + 2.0;
    const chord = useResolve ? resolveChord : chords[barIndex % chords.length];

    // Plucky arpeggio (gentle syncopated pattern)
    if (profile.arpLevel > 0.01) {
      const arpMask = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1];
      if (arpMask[stepInBar] === 1) {
        const arpNote = chord.arp[step % chord.arp.length];
        const pan = step % 2 === 0 ? -0.35 : 0.35;
        addTone(buf, stepTime, 0.22, arpNote, 0.095 * profile.arpLevel, {
          attackSec: 0.004,
          decayRate: 16,
          harmonic2: 0.18,
          pan,
        });

        // Upper octave sparkle in energetic climax (Mascot Racer & groove accents)
        if (profile.arpBrightLevel > 0.05 && stepInBar % 4 === 2) {
          addTone(
            buf,
            stepTime,
            0.18,
            arpNote * 2,
            0.055 * profile.arpBrightLevel,
            {
              attackSec: 0.003,
              decayRate: 20,
              pan: -pan,
            },
          );
        }
      }
    }

    // Soft pulse kick (beats 1 & 3 in intro, 4-on-the-floor in groove/climax)
    if (profile.kickLevel > 0.01) {
      const isQuarterBeat = stepInBar % 4 === 0;
      const isHalfBeat = stepInBar % 8 === 0;
      const triggerKick =
        scene.id === "s01_problem" ? isHalfBeat : isQuarterBeat;

      if (triggerKick) {
        addTone(buf, stepTime, 0.14, 112, 0.26 * profile.kickLevel, {
          attackSec: 0.003,
          decayRate: 26,
          freqEndHz: 48,
        });
      }
    }

    // Crisp light hi-hat on offbeat 8ths (and subtle 16ths in climax)
    if (profile.hatLevel > 0.01) {
      const isOffbeatEighth = stepInBar % 4 === 2;
      const isGhostSixteenth =
        scene.id === "s07_mascotracer" &&
        (stepInBar % 4 === 1 || stepInBar % 4 === 3);

      if (isOffbeatEighth || isGhostSixteenth) {
        const hatDur = isOffbeatEighth ? 0.042 : 0.025;
        const hatAmp = (isOffbeatEighth ? 0.055 : 0.028) * profile.hatLevel;
        const startIdx = Math.round(stepTime * TARGET_SAMPLE_RATE);
        const len = Math.round(hatDur * TARGET_SAMPLE_RATE);
        let prevNoise = 0;

        for (let k = 0; k < len; k++) {
          const idx = startIdx + k;
          if (idx >= numSamples) break;
          const raw = rng() * 2 - 1;
          const hpNoise = raw - prevNoise * 0.92; // Simple crisp high-pass
          prevNoise = raw;
          const env = Math.exp(-k / (TARGET_SAMPLE_RATE * (hatDur * 0.28)));
          const s = hpNoise * hatAmp * env;
          buf.left[idx] += s * 0.9;
          buf.right[idx] += s * 1.1;
        }
      }
    }
  }

  // Final pass: gentle 42Hz high-pass + smooth fade-in (0.4s) + 2.5s outro fade-out
  const fadeInSamples = Math.round(0.4 * TARGET_SAMPLE_RATE);
  for (let i = 0; i < numSamples; i++) {
    const t = i / TARGET_SAMPLE_RATE;
    const inL = buf.left[i];
    const inR = buf.right[i];

    hpOutL = hpAlpha * (hpOutL + inL - hpPrevL);
    hpOutR = hpAlpha * (hpOutR + inR - hpPrevR);
    hpPrevL = inL;
    hpPrevR = inR;

    let env = 1;
    if (i < fadeInSamples) {
      env *= i / fadeInSamples;
    }
    if (t > outroFadeStartSec) {
      const fadeProgress = clamp((t - outroFadeStartSec) / 2.5, 0, 1);
      // Smooth cosine fade-out
      env *= 0.5 * (1 + Math.cos(Math.PI * fadeProgress));
    }

    buf.left[i] = hpOutL * env;
    buf.right[i] = hpOutR * env;
  }

  // Normalize BGM stem to -3 dBFS headroom before FFmpeg ducking & mixing
  normalizeStereoBuffer(buf, dbToLinear(-3));
  writeStereoWav(outputPath, buf);
}

async function buildVoiceStem(
  manifest: VoiceManifest,
  outputPath: string,
): Promise<void> {
  ensureDir(path.dirname(outputPath));

  const inputs: string[] = [];
  const filterParts: string[] = [];
  const mixInputs: string[] = [];

  for (let i = 0; i < manifest.scenes.length; i++) {
    const scene = manifest.scenes[i];
    const voicePath = path.isAbsolute(scene.voiceFile)
      ? scene.voiceFile
      : path.resolve(DEMO_ROOT, scene.voiceFile);

    if (!fs.existsSync(voicePath)) {
      throw new Error(
        `Missing voice WAV for ${manifest.locale}/${scene.id}: ${voicePath}. Run voice-engine.ts first.`,
      );
    }

    inputs.push("-i", voicePath);
    const delayMs = Math.max(0, Math.round(scene.voiceStartSec * 1000));
    filterParts.push(
      `[${i}:a]aformat=sample_fmts=fltp:sample_rates=${TARGET_SAMPLE_RATE}:channel_layouts=stereo,adelay=${delayMs}|${delayMs},apad=whole_dur=${manifest.totalDurationSec.toFixed(6)}[v${i}]`,
    );
    mixInputs.push(`[v${i}]`);
  }

  // Warm broadcast voice chain (-18dB linear threshold = 0.1259)
  const voiceChain = [
    "highpass=f=85",
    "equalizer=f=280:t=q:w=1.2:g=-2.0",
    "equalizer=f=3200:t=q:w=1.4:g=2.0",
    "acompressor=threshold=0.1259:ratio=3:attack=10:release=120:makeup=2",
    "alimiter=limit=0.92",
  ].join(",");

  const filterComplex = [
    ...filterParts,
    `${mixInputs.join("")}amix=inputs=${manifest.scenes.length}:duration=first:dropout_transition=0:normalize=0[vraw]`,
    `[vraw]${voiceChain},atrim=0:${manifest.totalDurationSec.toFixed(6)}[vout]`,
  ].join(";");

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      ...inputs,
      "-filter_complex",
      filterComplex,
      "-map",
      "[vout]",
      "-ar",
      String(TARGET_SAMPLE_RATE),
      "-ac",
      String(TARGET_CHANNELS),
      "-c:a",
      "pcm_s16le",
      outputPath,
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );
}

function parseLoudnormJsonFromStderr(stderr: string): LoudnormStats {
  const matches = stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/g);
  if (!matches || matches.length === 0) {
    throw new Error(
      `Failed to parse FFmpeg loudnorm JSON from output:\n${stderr}`,
    );
  }
  return JSON.parse(matches[matches.length - 1]) as LoudnormStats;
}

async function measureLoudness(filePath: string): Promise<LoudnormStats> {
  const { stderr } = await execFileAsync(
    "ffmpeg",
    [
      "-hide_banner",
      "-i",
      filePath,
      "-af",
      "loudnorm=I=-16:TP=-1.0:LRA=11:print_format=json",
      "-f",
      "null",
      "-",
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  );
  return parseLoudnormJsonFromStderr(stderr);
}

async function masterAudioForLocale(
  manifest: VoiceManifest,
  sfxLibrary: Record<SfxEffectName, StereoBuffer>,
): Promise<AudioMetricsReport> {
  const localeDir = path.join(TMP_EXPLAINER_DIR, manifest.locale);
  const stemsDir = path.join(localeDir, "stems");
  ensureDir(stemsDir);

  const voiceStemPath = path.join(stemsDir, "voice-stem.wav");
  const bgmStemPath = path.join(stemsDir, "bgm-stem.wav");
  const sfxStemPath = path.join(stemsDir, "sfx-stem.wav");
  const premasterPath = path.join(stemsDir, "premaster-mix.wav");
  const masterWavPath = path.join(localeDir, "master-audio.wav");
  const masterM4aPath = path.join(localeDir, "master-audio.m4a");
  const metricsPath = path.join(localeDir, "audio-metrics.json");

  console.log(
    `[audio-engine] Processing ${manifest.locale} (${manifest.totalDurationSec.toFixed(2)}s, ${manifest.scenes.length} scenes)...`,
  );

  // 1. Voice stem
  await buildVoiceStem(manifest, voiceStemPath);
  console.log(
    `  - Built voice stem: ${path.relative(DEMO_ROOT, voiceStemPath)}`,
  );

  // 2. Procedural BGM stem
  buildProceduralBgmStem(manifest, bgmStemPath);
  console.log(
    `  - Built procedural BGM stem: ${path.relative(DEMO_ROOT, bgmStemPath)}`,
  );

  // 3. Procedural SFX stem
  buildSfxStem(manifest, sfxLibrary, sfxStemPath);
  console.log(
    `  - Built procedural SFX stem: ${path.relative(DEMO_ROOT, sfxStemPath)}`,
  );

  // 4. Sidechain ducking (-28dB linear threshold = 0.0398) + 3-stem premaster mix
  const mixFilter = [
    "[0:a]asplit=2[voice_mix][voice_sc]",
    "[1:a]volume=-15dB[bgm_base]",
    "[bgm_base][voice_sc]sidechaincompress=threshold=0.0398:ratio=4:attack=40:release=320:makeup=1[bgm_ducked]",
    "[2:a]volume=-9dB[sfx_level]",
    "[voice_mix][bgm_ducked][sfx_level]amix=inputs=3:duration=first:dropout_transition=0:normalize=0[mixed]",
  ].join(";");

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      voiceStemPath,
      "-i",
      bgmStemPath,
      "-i",
      sfxStemPath,
      "-filter_complex",
      mixFilter,
      "-map",
      "[mixed]",
      "-ar",
      String(TARGET_SAMPLE_RATE),
      "-ac",
      String(TARGET_CHANNELS),
      "-c:a",
      "pcm_s16le",
      "-t",
      manifest.totalDurationSec.toFixed(6),
      premasterPath,
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );

  // 5. 2-Pass EBU R128 loudness normalization (I=-16 LUFS, TP=-1.0 dBTP, LRA=11 LU)
  const pass1Stats = await measureLoudness(premasterPath);

  const pass2Filter = [
    `loudnorm=I=-16:TP=-1.0:LRA=11`,
    `measured_I=${pass1Stats.input_i}`,
    `measured_TP=${pass1Stats.input_tp}`,
    `measured_LRA=${pass1Stats.input_lra}`,
    `measured_thresh=${pass1Stats.input_thresh}`,
    `offset=${pass1Stats.target_offset}`,
    `linear=true`,
    `print_format=summary`,
  ].join(":");

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      premasterPath,
      "-af",
      pass2Filter,
      "-ar",
      String(TARGET_SAMPLE_RATE),
      "-ac",
      String(TARGET_CHANNELS),
      "-c:a",
      "pcm_s16le",
      masterWavPath,
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );

  // Encode AAC 192k 48kHz stereo M4A
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      masterWavPath,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      String(TARGET_SAMPLE_RATE),
      "-ac",
      String(TARGET_CHANNELS),
      "-movflags",
      "+faststart",
      masterM4aPath,
    ],
    { maxBuffer: 20 * 1024 * 1024 },
  );

  // Clean up temporary premaster mix
  if (fs.existsSync(premasterPath)) {
    fs.rmSync(premasterPath, { force: true });
  }

  // 6. Final verification pass on master-audio.wav
  const verified = await measureLoudness(masterWavPath);
  const measuredI = Number.parseFloat(verified.input_i);
  const measuredTp = Number.parseFloat(verified.input_tp);
  const measuredLra = Number.parseFloat(verified.input_lra);
  const measuredThresh = Number.parseFloat(verified.input_thresh);

  const report: AudioMetricsReport = {
    locale: manifest.locale,
    generatedAt: new Date().toISOString(),
    sampleRate: TARGET_SAMPLE_RATE,
    channels: TARGET_CHANNELS,
    durationSec: manifest.totalDurationSec,
    targets: {
      integratedLufs: -16,
      truePeakDbTp: -1.0,
      loudnessRangeLu: 11,
    },
    measured: {
      input_i: measuredI,
      input_tp: measuredTp,
      input_lra: measuredLra,
      input_thresh: measuredThresh,
    },
    checks: {
      withinTargetLufs: Math.abs(measuredI - -16) <= 1.0,
      truePeakSafe: measuredTp <= -0.5,
      noClipping: measuredTp < 0.0,
    },
    stems: {
      voice: path.relative(DEMO_ROOT, voiceStemPath).split(path.sep).join("/"),
      bgm: path.relative(DEMO_ROOT, bgmStemPath).split(path.sep).join("/"),
      sfx: path.relative(DEMO_ROOT, sfxStemPath).split(path.sep).join("/"),
    },
    outputs: {
      masterWav: path
        .relative(DEMO_ROOT, masterWavPath)
        .split(path.sep)
        .join("/"),
      masterM4a: path
        .relative(DEMO_ROOT, masterM4aPath)
        .split(path.sep)
        .join("/"),
    },
  };

  fs.writeFileSync(metricsPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(
    `  - Mastered ${manifest.locale}: I=${measuredI.toFixed(2)} LUFS, TP=${measuredTp.toFixed(2)} dBTP, LRA=${measuredLra.toFixed(2)} LU -> ${path.relative(DEMO_ROOT, metricsPath)}`,
  );

  return report;
}

function loadVoiceManifest(locale: ExplainerLocale): VoiceManifest {
  const manifestPath = path.join(
    TMP_EXPLAINER_DIR,
    locale,
    "voice-manifest.json",
  );
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Voice manifest not found at ${manifestPath}. Run voice-engine.ts --locale=${locale} first.`,
    );
  }
  const raw = fs.readFileSync(manifestPath, "utf8");
  const parsed = JSON.parse(raw) as VoiceManifest;
  if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
    throw new Error(`Voice manifest at ${manifestPath} contains no scenes.`);
  }
  return parsed;
}

function parseCliArgs(argv: string[]): { locales: ExplainerLocale[] } {
  let localeArg = "all";

  for (const arg of argv) {
    if (arg.startsWith("--locale=")) {
      localeArg = arg.slice("--locale=".length);
    } else if (arg === "--help" || arg === "-h") {
      console.log(`Usage: tsx explainer/scripts/audio-engine.ts [options]

Options:
  --locale=pt-BR|en-US|all    Target locale(s) to mix & master (default: all)
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  if (localeArg === "all") {
    return { locales: [...VALID_LOCALES] };
  }
  if (VALID_LOCALES.includes(localeArg as ExplainerLocale)) {
    return { locales: [localeArg as ExplainerLocale] };
  }
  throw new Error(
    `Invalid --locale="${localeArg}". Expected one of: pt-BR, en-US, all`,
  );
}

async function main(): Promise<void> {
  const { locales } = parseCliArgs(process.argv.slice(2));
  console.log(
    `[audio-engine] Synthesizing original procedural SFX library (${ALL_SFX_EFFECTS.length} effects)...`,
  );
  const sfxLibrary = generateAllSfxFiles();

  for (const locale of locales) {
    const manifest = loadVoiceManifest(locale);
    await masterAudioForLocale(manifest, sfxLibrary);
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[audio-engine] ERROR: ${message}`);
    process.exit(1);
  });
}
