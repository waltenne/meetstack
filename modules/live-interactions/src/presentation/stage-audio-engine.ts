import type { QuizAudioSettings, QuizSoundTheme } from "@meetstack/contracts";

export type StageSoundEvent =
  | "lobby_enter"
  | "participant_join"
  | "question_intro"
  | "countdown_tick"
  | "question_start"
  | "question_background"
  | "countdown_warning"
  | "question_timeout"
  | "answer_reveal"
  | "leaderboard_enter"
  | "podium_reveal"
  | "podium_intro"
  | "podium_suspense"
  | "bronze_reveal"
  | "silver_reveal"
  | "champion_suspense"
  | "champion_reveal"
  | "trophy_reveal"
  | "celebration"
  | "podium_idle"
  | "podium_exit"
  | "session_complete";

type BgmTrack = "lobby" | "question" | "celebration" | null;

const THEME_SCALES: Record<QuizSoundTheme, number[]> = {
  classic: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], // C major pentatonic
  arcade: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33], // D minor pentatonic
  gameshow: [261.63, 329.63, 392.0, 493.88, 523.25, 659.25], // Cmaj7 heroic
  cozy: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // Warm A minor
};

/**
 * Local-First Procedural Web Audio Engine exclusively for the Quiz Stage.
 * Zero external CDN or third-party API dependencies.
 * Never instantiate in Host Console or Participant views.
 */
export class StageAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private muted = false;
  private unlocked = false;
  private blocked = false;
  private audioLeader = true;
  private settings: QuizAudioSettings;

  private currentTrack: BgmTrack = null;
  private bgmInterval: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  private lastEventKey: string | null = null;
  private lastEventAt = 0;

  constructor(initialSettings?: Partial<QuizAudioSettings>) {
    this.settings = {
      enabled: false,
      soundTheme: "classic",
      backgroundMusic: true,
      soundEffects: true,
      musicVolume: 0.5,
      effectsVolume: 0.8,
      lobbyMusic: true,
      questionMusic: true,
      countdownEffect: true,
      celebrationMusic: true,
      ...initialSettings,
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      this.blocked = true;
      return null;
    }
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const bgm = ctx.createGain();
      const sfx = ctx.createGain();

      bgm.connect(master);
      sfx.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.bgmGain = bgm;
      this.sfxGain = sfx;
      this.applyVolumes();

      if (ctx.state === "running") {
        this.unlocked = true;
        this.blocked = false;
      } else {
        this.blocked = true;
      }
      return ctx;
    } catch {
      this.blocked = true;
      return null;
    }
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.unlocked = ctx.state === "running";
      this.blocked = !this.unlocked;
      this.applyVolumes();
      return this.unlocked;
    } catch {
      this.blocked = true;
      return false;
    }
  }

  updateSettings(next: Partial<QuizAudioSettings>) {
    this.settings = { ...this.settings, ...next };
    this.applyVolumes();
    if (!this.settings.enabled || !this.settings.backgroundMusic) {
      this.stopBgm();
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyVolumes();
  }

  setAudioLeader(isLeader: boolean) {
    this.audioLeader = isLeader;
    if (!isLeader) {
      this.stopBgm();
    }
    this.applyVolumes();
  }

  setVolumes(musicVolume: number, effectsVolume: number) {
    this.settings = {
      ...this.settings,
      musicVolume: Math.max(0, Math.min(1, musicVolume)),
      effectsVolume: Math.max(0, Math.min(1, effectsVolume)),
    };
    this.applyVolumes();
  }

  getStatus() {
    return {
      enabled: this.settings.enabled,
      unlocked: this.unlocked,
      blocked: this.blocked,
      muted: this.muted,
      audioLeader: this.audioLeader,
      active:
        this.settings.enabled &&
        this.unlocked &&
        !this.muted &&
        this.audioLeader,
      currentTrack: this.currentTrack,
      musicVolume: this.settings.musicVolume,
      effectsVolume: this.settings.effectsVolume,
    };
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const active =
      this.settings.enabled && !this.muted && this.audioLeader ? 1 : 0;
    this.masterGain.gain.setTargetAtTime(active, now, 0.04);
    this.bgmGain.gain.setTargetAtTime(
      this.settings.backgroundMusic ? this.settings.musicVolume * 0.25 : 0,
      now,
      0.08,
    );
    this.sfxGain.gain.setTargetAtTime(
      this.settings.soundEffects ? this.settings.effectsVolume * 0.45 : 0,
      now,
      0.03,
    );
  }

  private duckBgm(durationMs = 350) {
    if (!this.ctx || !this.bgmGain || !this.settings.backgroundMusic) return;
    const now = this.ctx.currentTime;
    const base = this.settings.musicVolume * 0.25;
    this.bgmGain.gain.setTargetAtTime(base * 0.35, now, 0.03);
    this.bgmGain.gain.setTargetAtTime(base, now + durationMs / 1000, 0.12);
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    channel: "bgm" | "sfx",
    delaySec = 0,
    gainScale = 1,
  ) {
    const ctx = this.ctx;
    const target = channel === "bgm" ? this.bgmGain : this.sfxGain;
    if (!ctx || !target || ctx.state !== "running") return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.001, 0.35 * gainScale),
      start + 0.02,
    );
    env.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(env);
    env.connect(target);
    osc.start(start);
    osc.stop(start + durationSec + 0.03);
  }

  startBgm(track: Exclude<BgmTrack, null>) {
    if (
      !this.settings.enabled ||
      !this.settings.backgroundMusic ||
      !this.audioLeader ||
      !this.unlocked
    ) {
      return;
    }
    if (track === "lobby" && !this.settings.lobbyMusic) return;
    if (track === "question" && !this.settings.questionMusic) return;
    if (track === "celebration" && !this.settings.celebrationMusic) return;
    if (this.currentTrack === track && this.bgmInterval) return;

    this.stopBgm();
    this.currentTrack = track;
    this.bgmStep = 0;

    const scale =
      THEME_SCALES[this.settings.soundTheme] ?? THEME_SCALES.classic;
    const tempoMs =
      track === "question" ? 420 : track === "celebration" ? 320 : 750;
    const wave: OscillatorType =
      this.settings.soundTheme === "arcade"
        ? "square"
        : this.settings.soundTheme === "cozy"
          ? "sine"
          : "triangle";

    const tick = () => {
      if (!this.ctx || this.ctx.state !== "running") return;
      const idx =
        track === "question"
          ? [0, 2, 3, 2, 4, 2, 3, 1][this.bgmStep % 8]!
          : track === "celebration"
            ? [0, 2, 4, 5, 4, 5][this.bgmStep % 6]!
            : [0, 2, 4, 3][this.bgmStep % 4]!;
      const freq = scale[idx % scale.length]!;
      this.playTone(
        freq,
        (tempoMs / 1000) * 0.85,
        wave,
        "bgm",
        0,
        track === "lobby" ? 0.55 : 0.75,
      );
      this.bgmStep += 1;
    };

    tick();
    this.bgmInterval = setInterval(tick, tempoMs);
  }

  stopBgm() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
    this.currentTrack = null;
  }

  playEvent(
    event: StageSoundEvent,
    dedupeKey?: string,
    options?: { retro?: boolean },
  ) {
    if (
      !this.settings.enabled ||
      this.muted ||
      !this.audioLeader ||
      !this.unlocked
    ) {
      return;
    }
    const now = Date.now();
    const key = dedupeKey ?? event;
    if (key === this.lastEventKey && now - this.lastEventAt < 250) {
      return;
    }
    this.lastEventKey = key;
    this.lastEventAt = now;

    const scale = options?.retro
      ? THEME_SCALES.arcade
      : (THEME_SCALES[this.settings.soundTheme] ?? THEME_SCALES.classic);
    const sfxWave: OscillatorType =
      options?.retro || this.settings.soundTheme === "arcade"
        ? "square"
        : "triangle";

    switch (event) {
      case "lobby_enter":
        this.startBgm("lobby");
        break;
      case "participant_join":
        if (this.settings.soundEffects) {
          this.playTone(scale[4]!, 0.12, "sine", "sfx", 0, 0.5);
        }
        break;
      case "question_intro":
        this.stopBgm();
        if (this.settings.soundEffects) {
          this.playTone(scale[0]!, 0.14, sfxWave, "sfx", 0);
          this.playTone(scale[2]!, 0.18, sfxWave, "sfx", 0.11);
        }
        break;
      case "countdown_tick":
        if (this.settings.soundEffects && this.settings.countdownEffect) {
          this.playTone(587.33, 0.09, "sine", "sfx", 0, 0.7);
        }
        break;
      case "question_start":
        if (this.settings.soundEffects) {
          this.playTone(scale[2]!, 0.12, sfxWave, "sfx", 0);
          this.playTone(scale[5]!, 0.22, sfxWave, "sfx", 0.09);
        }
        this.startBgm("question");
        break;
      case "question_background":
        this.startBgm("question");
        break;
      case "countdown_warning":
        if (this.settings.soundEffects && this.settings.countdownEffect) {
          this.duckBgm(220);
          this.playTone(880, 0.08, "triangle", "sfx", 0, 0.8);
        }
        break;
      case "question_timeout":
        this.stopBgm();
        if (this.settings.soundEffects) {
          this.playTone(440, 0.16, sfxWave, "sfx", 0);
          this.playTone(329.63, 0.28, sfxWave, "sfx", 0.14);
        }
        break;
      case "answer_reveal":
        this.stopBgm();
        if (this.settings.soundEffects) {
          this.playTone(scale[0]!, 0.14, sfxWave, "sfx", 0);
          this.playTone(scale[2]!, 0.14, sfxWave, "sfx", 0.1);
          this.playTone(scale[4]!, 0.24, sfxWave, "sfx", 0.2);
        }
        break;
      case "leaderboard_enter":
        this.stopBgm();
        if (this.settings.soundEffects) {
          this.playTone(scale[2]!, 0.15, sfxWave, "sfx", 0);
          this.playTone(scale[3]!, 0.15, sfxWave, "sfx", 0.12);
          this.playTone(scale[5]!, 0.28, sfxWave, "sfx", 0.24);
        }
        break;
      case "podium_intro":
      case "podium_suspense":
        this.startBgm("lobby");
        if (this.settings.soundEffects) {
          this.playTone(scale[0]! * 0.5, 0.35, "sine", "sfx", 0, 0.65);
          this.playTone(scale[2]! * 0.5, 0.35, "triangle", "sfx", 0.18, 0.55);
        }
        break;
      case "bronze_reveal":
        if (this.settings.soundEffects) {
          this.duckBgm(380);
          this.playTone(scale[1]!, 0.16, sfxWave, "sfx", 0);
          this.playTone(scale[3]!, 0.28, sfxWave, "sfx", 0.12);
        }
        break;
      case "silver_reveal":
        if (this.settings.soundEffects) {
          this.duckBgm(420);
          this.playTone(scale[2]!, 0.16, sfxWave, "sfx", 0);
          this.playTone(scale[4]!, 0.16, sfxWave, "sfx", 0.11);
          this.playTone(scale[5]!, 0.3, sfxWave, "sfx", 0.22);
        }
        break;
      case "champion_suspense":
        this.stopBgm();
        if (this.settings.soundEffects) {
          // Dramatic low pulse suspense beat
          this.playTone(scale[0]! * 0.5, 0.28, "sine", "sfx", 0, 0.85);
          this.playTone(scale[0]! * 0.5, 0.32, "sine", "sfx", 0.42, 0.9);
        }
        break;
      case "champion_reveal":
      case "trophy_reveal":
      case "podium_reveal":
      case "celebration":
        if (this.settings.soundEffects) {
          this.playTone(scale[0]!, 0.14, sfxWave, "sfx", 0);
          this.playTone(scale[2]!, 0.14, sfxWave, "sfx", 0.1);
          this.playTone(scale[4]!, 0.14, sfxWave, "sfx", 0.2);
          this.playTone(scale[5]!, 0.48, sfxWave, "sfx", 0.3);
        }
        this.startBgm("celebration");
        break;
      case "podium_idle":
        // Keep gentle ambient loop or lower energy
        this.startBgm("lobby");
        break;
      case "podium_exit":
      case "session_complete":
        this.stopBgm();
        break;
    }
  }

  stopAll() {
    this.stopBgm();
  }

  dispose() {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
    }
  }
}
