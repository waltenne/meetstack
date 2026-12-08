import React from "react";
import { Clock } from "lucide-react";
import { cn } from "./cn.js";
import { Progress } from "./Progress.js";

/**
 * Formats a duration in seconds as `mm:ss`, switching to `h:mm:ss` after the
 * first hour. Negative and non-finite inputs are treated as zero so a broken
 * clock cannot render `NaN:NaN` on stage.
 */
export function formatElapsedTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds)
    ? Math.max(0, Math.floor(seconds))
    : 0;
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  const paddedMinutes = minutes.toString().padStart(2, "0");
  const paddedSeconds = remainingSeconds.toString().padStart(2, "0");

  return hours > 0
    ? `${hours}:${paddedMinutes}:${paddedSeconds}`
    : `${paddedMinutes}:${paddedSeconds}`;
}

export interface PresentationTimerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Elapsed time in seconds. */
  elapsedSeconds: number;
  /** Planned duration in seconds. When provided, the timer reports pacing and overtime. */
  targetSeconds?: number;
  /** Pauses the pulse animation and dims the readout. Defaults to true. */
  isRunning?: boolean;
  /** Optional caption rendered before the readout. */
  label?: string;
  /** Renders a pacing bar when a target is known. Defaults to false. */
  showProgress?: boolean;
}

export function PresentationTimer({
  elapsedSeconds,
  targetSeconds,
  isRunning = true,
  label,
  showProgress = false,
  className,
  ...props
}: PresentationTimerProps) {
  const elapsed = Number.isFinite(elapsedSeconds)
    ? Math.max(0, Math.floor(elapsedSeconds))
    : 0;
  const target =
    typeof targetSeconds === "number" && Number.isFinite(targetSeconds)
      ? Math.max(0, Math.floor(targetSeconds))
      : undefined;

  const isOvertime = target !== undefined && target > 0 && elapsed > target;
  const remaining =
    target !== undefined ? Math.max(0, target - elapsed) : undefined;
  const progress =
    target !== undefined && target > 0
      ? Math.min(100, Math.round((elapsed / target) * 100))
      : 0;

  const elapsedLabel = formatElapsedTime(elapsed);
  const accessibleLabel = [
    label ?? "Tempo decorrido",
    elapsedLabel,
    target !== undefined ? `de ${formatElapsedTime(target)}` : null,
    isOvertime && remaining !== undefined
      ? `excedido em ${formatElapsedTime(elapsed - target)}`
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cn(
        "inline-flex flex-col gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border text-foreground select-none transition-colors",
        isOvertime && "bg-amber-500/10 border-amber-500/30 text-amber-400",
        !isRunning && "opacity-60",
        className,
      )}
      {...props}
    >
      <div
        role="timer"
        aria-live="off"
        aria-label={accessibleLabel}
        className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums"
      >
        <Clock
          className={cn(
            "w-3.5 h-3.5 text-cyan-400",
            isOvertime && "text-amber-400",
            !isRunning && "text-muted-foreground",
          )}
          aria-hidden="true"
        />
        {label && (
          <span className="text-[11px] font-sans text-muted-foreground">
            {label}
          </span>
        )}
        <span data-testid="presentation-timer-elapsed">{elapsedLabel}</span>
        {target !== undefined && (
          <span
            className="text-muted-foreground"
            data-testid="presentation-timer-target"
          >
            / {formatElapsedTime(target)}
          </span>
        )}
      </div>

      {showProgress && target !== undefined && target > 0 && (
        <Progress
          value={progress}
          aria-label={`Progresso do cronômetro: ${progress}%`}
          className="h-1 w-full"
        />
      )}
    </div>
  );
}
