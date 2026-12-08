class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.25;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = "square",
    delay = 0,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(this.volume * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  playCountdownBeep() {
    this.tone(440, 0.1, "square");
  }

  playStartHorn() {
    this.tone(660, 0.14, "square", 0);
    this.tone(880, 0.22, "square", 0.12);
  }

  playVictoryFanfare() {
    this.tone(523.25, 0.12, "triangle", 0);
    this.tone(659.25, 0.12, "triangle", 0.12);
    this.tone(783.99, 0.14, "triangle", 0.24);
    this.tone(1046.5, 0.35, "triangle", 0.38);
  }
}

export const retroAudio = new RetroAudioEngine();
