import React from "react";
import { Users } from "lucide-react";
import { cn } from "./cn.js";

/** Clamps a participant count to a non-negative integer. */
export function normalizeParticipantCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

/**
 * Human-readable participant total, in pt-BR. With a known capacity it reads
 * `3 de 20 participantes`; without one it reads `3 participantes`.
 */
export function formatParticipantCount(count: number, total?: number): string {
  const safeCount = normalizeParticipantCount(count);
  const noun =
    safeCount === 1 && total === undefined ? "participante" : "participantes";

  if (total === undefined) {
    return `${safeCount} ${noun}`;
  }

  const safeTotal = normalizeParticipantCount(total);
  return `${safeCount} de ${safeTotal} participantes`;
}

export interface ParticipantCounterProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current number of connected participants. */
  count: number;
  /** Optional capacity. When provided, renders `count de total`. */
  total?: number;
  /** Visible caption before the numbers. */
  label?: string;
  /** Announces updates to screen readers. Defaults to true. */
  live?: boolean;
  /** Hides the users icon when the surrounding UI already provides one. */
  showIcon?: boolean;
}

export function ParticipantCounter({
  count,
  total,
  label,
  live = true,
  showIcon = true,
  className,
  ...props
}: ParticipantCounterProps) {
  const safeCount = normalizeParticipantCount(count);
  const safeTotal =
    total === undefined ? undefined : normalizeParticipantCount(total);
  const isFull =
    safeTotal !== undefined && safeTotal > 0 ? safeCount >= safeTotal : false;
  const description = formatParticipantCount(safeCount, safeTotal);

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card border border-border text-foreground select-none",
        isFull && "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
        className,
      )}
      aria-live={live ? "polite" : "off"}
      aria-label={[label, description].filter(Boolean).join(": ")}
      {...props}
    >
      {showIcon && (
        <Users
          className={cn(
            "w-3.5 h-3.5 text-cyan-400",
            isFull && "text-emerald-400",
          )}
          aria-hidden="true"
        />
      )}
      {label && (
        <span className="text-[11px] text-muted-foreground" aria-hidden="true">
          {label}
        </span>
      )}
      <span className="font-mono text-xs tabular-nums" aria-hidden="true">
        <span data-testid="participant-counter-count">{safeCount}</span>
        {safeTotal !== undefined && (
          <span className="text-muted-foreground">
            {" "}
            de <span data-testid="participant-counter-total">{safeTotal}</span>
          </span>
        )}
      </span>
    </div>
  );
}
