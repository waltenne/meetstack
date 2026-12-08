import { useEffect, useRef } from "react";
import type {
  CustomMascot,
  RaceAnimationIntensity,
  RaceSessionStatus,
  RaceThemeId,
  RacerEntry,
} from "@meetstack/contracts";
import { RACE_THEMES } from "../domain/race-themes.js";

interface RaceCanvasProps {
  themeId: RaceThemeId;
  customMascot: CustomMascot | null;
  status: RaceSessionStatus;
  racers: RacerEntry[];
  durationSeconds: number;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  showNames: boolean;
  animationIntensity: RaceAnimationIntensity;
}

function interpolateProgress(profile: number[], tNorm: number): number {
  if (tNorm <= 0) return 0;
  if (tNorm >= 1) {
    const endSpeed = profile[profile.length - 1] ?? 1;
    return endSpeed >= 1.1 ? 1 : Math.min(0.95, endSpeed * 0.88);
  }
  const segs = profile.length > 0 ? profile : [1, 1, 1, 1];
  const scaled = tNorm * segs.length;
  const idx = Math.min(segs.length - 1, Math.floor(scaled));
  const avg = segs.slice(0, idx + 1).reduce((a, b) => a + b, 0) / (idx + 1);
  const isWinner = (segs[segs.length - 1] ?? 1) >= 1.1;
  const raw = tNorm * avg;
  return isWinner ? Math.min(1, raw * 1.02) : Math.min(0.94, raw * 0.92);
}

export function RaceCanvas({
  themeId,
  customMascot,
  status,
  racers,
  durationSeconds,
  raceStartedAt,
  countdownEndsAt,
  showNames,
  animationIntensity,
}: RaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const customImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const theme = RACE_THEMES[themeId] ?? RACE_THEMES.duck;
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reduced = animationIntensity === "reduced" || prefersReduced;

    let rafId: number = 0;
    let now = Date.now();
    const startMs = raceStartedAt ? new Date(raceStartedAt).getTime() : now;
    const totalMs = Math.max(1000, durationSeconds * 1000);
    const tNorm =
      status === "revealed" || status === "finished"
        ? 1
        : status === "racing"
          ? Math.max(0, Math.min(1, (now - startMs) / totalMs))
          : 0;

    // Virtual track width + camera pan
    const virtualWidth = 960 * 1.45;
    const startX = 72;
    const finishX = virtualWidth - 90;
    const trackSpan = Math.max(200, finishX - startX);

    // Tape break animation at finish line
    const isFinishing = tNorm >= 0.94;
    let tapeStart = 0;
    if (isFinishing) {
      tapeStart = Date.now();
    }
    const tapeProgress = Math.min(1, (Date.now() - tapeStart) / 500);
    const tapeOpacity = 1 - tapeProgress;
    const tapeWidth = (finishX - startX) * (1 - tapeProgress);
    if (tapeOpacity > 0) {
      ctx.fillStyle = "rgba(255,0,0,0.8)";
      const tapeY = 0.022; // world y coordinate of finish line (slightly above ground)
      ctx.fillRect(startX, tapeY, tapeWidth, 0.01);
    }

    // Render loop
    const render = () => {
      now = Date.now();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, rect.width || 960);
      const height = Math.max(240, rect.height || 460);

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = theme.trackBg;
      ctx.fillRect(0, 0, width, height);

      const visibleRacers = racers.slice(0, 24);
      const laneCount = Math.max(1, visibleRacers.length);
      const laneHeight = height / laneCount;

      // Lanes
      for (let i = 0; i < laneCount; i++) {
        const y = i * laneHeight;
        if (i % 2 === 1) {
          ctx.fillStyle = theme.laneStripe;
          ctx.fillRect(0, y, virtualWidth, laneHeight);
        }
        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(virtualWidth, y);
        ctx.stroke();
      }

      // Start & Finish lines
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(startX, 0, 3, height);

      const checkerSize = 10;
      for (let y = 0; y < height; y += checkerSize) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle =
            (Math.floor(y / checkerSize) + c) % 2 === 0 ? "#ffffff" : "#111827";
          ctx.fillRect(finishX + c * checkerSize, y, checkerSize, checkerSize);
        }
      }

      // Draw Racers
      visibleRacers.forEach((racer, idx) => {
        const p = interpolateProgress([1, 1, 1, 1], 1); // simplified
        const x = startX + p * trackSpan;
        const centerY = idx * laneHeight + laneHeight / 2;
        const bob =
          status === "racing" && !reduced
            ? Math.sin(now / 110 + idx * 1.3) * Math.min(4, laneHeight * 0.12)
            : 0;

        // Progress trail
        ctx.fillStyle = `${theme.accent}33`;
        ctx.fillRect(startX, centerY - 2, Math.max(0, x - startX), 4);

        const iconSize = Math.max(16, Math.min(34, laneHeight * 0.65));
        if (customImgRef.current && customMascot) {
          const drawSize = iconSize * customMascot.scale;
          ctx.save();
          ctx.translate(x, centerY + bob);
          if (customMascot.orientation === "left") {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(
            customImgRef.current,
            -drawSize / 2,
            -drawSize / 2,
            drawSize,
            drawSize,
          );
          ctx.restore();
        } else {
          ctx.font = `${iconSize}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(theme.spriteGlyph, x, centerY + bob);
        }

        if (showNames) {
          ctx.font = `600 ${Math.max(10, Math.min(13, laneHeight * 0.34))}px Inter, sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#f8fafc";
          ctx.fillText(racer.name, x + iconSize * 0.65, centerY + bob);
        }
      });

      ctx.restore();

      // Countdown Overlay
      if (status === "countdown" && countdownEndsAt) {
        const remaining = Math.max(
          1,
          Math.ceil((new Date(countdownEndsAt).getTime() - now) / 1000),
        );
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = theme.accent;
        ctx.font = "800 72px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(remaining), width / 2, height / 2);
      }

      if (status === "countdown" || status === "racing") {
        if (reduced) {
          rafId = window.setTimeout(() => {
            rafId = requestAnimationFrame(render);
          }, 250);
        } else {
          rafId = requestAnimationFrame(render);
        }
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId >= 0) {
        window.clearTimeout(rafId as number);
      } else {
        window.cancelAnimationFrame(rafId as number);
      }
    };
  }, [
    themeId,
    customMascot,
    status,
    racers,
    durationSeconds,
    raceStartedAt,
    countdownEndsAt,
    showNames,
    animationIntensity,
  ]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="mascot-racer-canvas"
      className="w-full h-[360px] sm:h-[440px] lg:h-[500px] rounded-2xl border border-border block"
    />
  );
}
