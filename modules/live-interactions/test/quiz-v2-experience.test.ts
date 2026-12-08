import { describe, it, expect } from "vitest";
import {
  QUIZ_THEMES,
  QUIZ_ANSWER_STYLES,
  getAnswerStyle,
  resolveQuizThemeStyle,
} from "../src/presentation/quiz-themes.js";
import { StageAudioEngine } from "../src/presentation/stage-audio-engine.js";

describe("Quiz 2.0 Theme System, Motion & Stage Audio Engine (M2/M3)", () => {
  it("QA-18: provides all 4 visual themes with distinct tokens and accessible answer shapes", () => {
    expect(Object.keys(QUIZ_THEMES)).toEqual([
      "classic",
      "arcade",
      "gameshow",
      "cozy",
    ]);
    expect(QUIZ_ANSWER_STYLES.length).toBeGreaterThanOrEqual(4);
    const shapes = new Set(QUIZ_ANSWER_STYLES.slice(0, 4).map((s) => s.shape));
    expect(shapes.size).toBe(4);
    expect(getAnswerStyle(0).shape).toBe("▲");
    expect(getAnswerStyle(1).shape).toBe("◆");
    expect(getAnswerStyle(2).shape).toBe("●");
    expect(getAnswerStyle(3).shape).toBe("■");
  });

  it("QA-19: resolves reduced, standard, and enhanced motion modes cleanly", () => {
    const reduced = resolveQuizThemeStyle({
      visualTheme: "arcade",
      colorMode: "dark",
      reducedMotion: true,
      motionIntensity: "enhanced",
    });
    expect(reduced.motionAttr).toBe("reduced");
    expect(reduced.isLight).toBe(false);

    const lightClassic = resolveQuizThemeStyle({
      visualTheme: "classic",
      colorMode: "light",
      motionIntensity: "standard",
      reducedMotion: false,
    });
    expect(lightClassic.isLight).toBe(true);
    expect(lightClassic.motionAttr).toBe("standard");
  });

  it("QA-15/QA-16/QA-17: StageAudioEngine falls back silently without Web Audio, handles mute/leader/dispose cleanly", async () => {
    const engine = new StageAudioEngine({
      enabled: true,
      soundTheme: "gameshow",
      musicVolume: 0.6,
      effectsVolume: 0.9,
    });

    // In Node/Vitest (no window.AudioContext), unlock gracefully returns false without throwing
    const unlocked = await engine.unlock();
    expect(unlocked).toBe(false);
    expect(engine.getStatus().active).toBe(false);

    // Triggering events while blocked/unavailable does not throw
    expect(() => {
      engine.playEvent("lobby_enter", "k1");
      engine.playEvent("question_start", "k2");
      engine.playEvent("answer_reveal", "k3");
      engine.playEvent("podium_reveal", "k4");
      engine.playEvent("session_complete", "k5");
    }).not.toThrow();

    engine.setMuted(true);
    expect(engine.getStatus().muted).toBe(true);

    engine.setAudioLeader(false);
    expect(engine.getStatus().audioLeader).toBe(false);

    engine.setVolumes(0.3, 0.7);
    expect(engine.getStatus().musicVolume).toBe(0.3);
    expect(engine.getStatus().effectsVolume).toBe(0.7);

    engine.dispose();
    expect(engine.getStatus().currentTrack).toBeNull();
  });
});
