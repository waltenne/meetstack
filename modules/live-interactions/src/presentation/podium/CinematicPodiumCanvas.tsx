import { useEffect, useRef, useState } from "react";
import type {
  QuizLeaderboardEntryV2,
  QuizPodiumPhase,
  QuizPodiumSettings,
} from "@meetstack/contracts";
import { PodiumSceneController, type ProjectedAnchor } from "./podium-scene.js";
import {
  resolveQualityProfile,
  stepDownQualityTier,
} from "./quality-manager.js";
import { WinnerOverlay } from "./WinnerOverlay.js";

export interface CinematicPodiumCanvasProps {
  phase: QuizPodiumPhase;
  revealedRanks: readonly number[];
  availableRanks: readonly number[];
  podium: readonly QuizLeaderboardEntryV2[];
  totalParticipants: number;
  settings: QuizPodiumSettings;
  accentColor?: string;
  reducedMotion: boolean;
  onWebGLFailure: (reason: string) => void;
}

export default function CinematicPodiumCanvas({
  phase,
  revealedRanks,
  availableRanks,
  podium,
  totalParticipants,
  settings,
  accentColor,
  reducedMotion,
  onWebGLFailure,
}: CinematicPodiumCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<PodiumSceneController | null>(null);
  const [anchors, setAnchors] = useState<ProjectedAnchor[]>([]);
  const [fpsDisplay, setFpsDisplay] = useState<number>(60);
  const [adaptiveTier, setAdaptiveTier] = useState<
    "low" | "medium" | "high" | null
  >(null);

  // Reset runtime adaptive tier when user explicitly changes quality setting
  useEffect(() => {
    setAdaptiveTier(null);
  }, [settings.quality, settings.style]);

  const livePropsRef = useRef({
    phase,
    revealedRanks,
    availableRanks,
    settings,
    reducedMotion,
  });
  livePropsRef.current = {
    phase,
    revealedRanks,
    availableRanks,
    settings,
    reducedMotion,
  };

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const effectiveRequestedQuality =
      settings.quality === "auto" && adaptiveTier
        ? adaptiveTier
        : settings.quality;
    const quality = resolveQualityProfile(
      effectiveRequestedQuality,
      reducedMotion,
      settings.effectsIntensity,
    );
    let controller: PodiumSceneController;
    try {
      controller = new PodiumSceneController(
        canvas,
        host.clientWidth || 1280,
        host.clientHeight || 640,
        settings,
        quality,
        accentColor,
      );
      controllerRef.current = controller;
    } catch {
      onWebGLFailure("webgl_init_failed");
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onWebGLFailure("webgl_context_lost");
    };
    canvas.addEventListener("webglcontextlost", handleContextLost, false);

    const resizeObserver = new ResizeObserver(() => {
      if (!host) return;
      controller.resize(host.clientWidth || 1280, host.clientHeight || 640);
    });
    resizeObserver.observe(host);

    let rafId = 0;
    let lastTime = performance.now();
    let lastRender = lastTime;
    let frameCounter = 0;
    let lowFpsStreak = 0;
    let fpsWindowStart = lastTime;
    const startClock = lastTime;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        lastTime = performance.now();
        lastRender = lastTime;
        frameCounter = 0;
        fpsWindowStart = lastTime;
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);

      // Pause GPU rendering while tab is hidden
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        lastTime = now;
        return;
      }

      const current = livePropsRef.current;

      // Throttle GPU rendering during celebration_idle to conserve resources
      if (current.phase === "celebration_idle") {
        const minInterval = 1000 / quality.idleTargetFps;
        if (now - lastRender < minInterval) return;
      }

      const deltaSec = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;
      lastRender = now;
      const timeSec = (now - startClock) / 1000;

      const nextAnchors = controller.renderFrame({
        phase: current.phase,
        revealedRanks: current.revealedRanks,
        availableRanks: current.availableRanks,
        timeSec,
        deltaSec,
        settings: current.settings,
        reducedMotion: current.reducedMotion,
      });

      // Update React overlay anchors smoothly (~15Hz to avoid React thrash)
      frameCounter += 1;
      if (frameCounter % 3 === 0) {
        setAnchors(nextAnchors);
      }
      if (now - fpsWindowStart >= 1000) {
        const measuredFps = Math.round(
          (frameCounter * 1000) / (now - fpsWindowStart),
        );
        setFpsDisplay(measuredFps);
        frameCounter = 0;
        fpsWindowStart = now;

        // Runtime adaptive quality step-down when sustained FPS < 24 in auto mode
        if (
          current.settings.quality === "auto" &&
          current.phase !== "celebration_idle" &&
          quality.tier !== "low"
        ) {
          if (measuredFps < 24) {
            lowFpsStreak += 1;
            if (lowFpsStreak >= 2) {
              lowFpsStreak = 0;
              setAdaptiveTier(stepDownQualityTier(quality.tier));
            }
          } else {
            lowFpsStreak = 0;
          }
        }
      }
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [
    settings.style,
    settings.quality,
    settings.effectsIntensity,
    adaptiveTier,
    accentColor,
    reducedMotion,
    onWebGLFailure,
  ]);

  return (
    <div
      ref={hostRef}
      data-testid="cinematic-podium-3d"
      data-podium-style={settings.style}
      data-podium-phase={phase}
      data-podium-quality={adaptiveTier ?? settings.quality}
      data-podium-fps={fpsDisplay}
      className="relative w-full h-[62vh] min-h-[460px] max-h-[820px] rounded-3xl overflow-hidden border border-white/15 shadow-2xl bg-[#050714]"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <WinnerOverlay
        phase={phase}
        style={settings.style}
        accentColor={accentColor}
        podium={podium}
        revealedRanks={revealedRanks}
        anchors={anchors}
        totalParticipants={totalParticipants}
        reducedMotion={reducedMotion}
      />
    </div>
  );
}
