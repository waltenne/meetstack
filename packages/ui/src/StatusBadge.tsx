import React from "react";
import { cn } from "./cn.js";

export type ConnectionState = "online" | "degraded" | "offline" | "connecting";

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  status: ConnectionState;
  label?: string;
  showDot?: boolean;
}

export function StatusBadge({
  status,
  label,
  showDot = true,
  className,
  ...props
}: StatusBadgeProps) {
  const statusConfig = {
    online: {
      color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      dot: "bg-emerald-500",
      pulse: "bg-emerald-400",
      defaultLabel: "Online",
    },
    degraded: {
      color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      dot: "bg-amber-500",
      pulse: "bg-amber-400",
      defaultLabel: "Degradado",
    },
    offline: {
      color: "bg-rose-500/10 text-rose-400 border-rose-500/20",
      dot: "bg-rose-500",
      pulse: "bg-rose-400",
      defaultLabel: "Offline",
    },
    connecting: {
      color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
      dot: "bg-cyan-500",
      pulse: "bg-cyan-400",
      defaultLabel: "Conectando...",
    },
  };

  const current = statusConfig[status] ?? statusConfig.offline;
  const displayLabel = label ?? current.defaultLabel;

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border select-none transition-colors",
        current.color,
        className,
      )}
      {...props}
    >
      {showDot && (
        <span className="relative flex h-2 w-2">
          {status !== "offline" && (
            <span
              className={cn(
                "animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full opacity-75",
                current.pulse,
              )}
            />
          )}
          <span
            className={cn(
              "relative inline-flex rounded-full h-2 w-2",
              current.dot,
            )}
          />
        </span>
      )}
      <span>{displayLabel}</span>
    </div>
  );
}
