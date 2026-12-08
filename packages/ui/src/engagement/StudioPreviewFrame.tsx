import * as React from "react";
import { Monitor, Smartphone } from "lucide-react";
import { cn } from "../cn.js";
import { Badge } from "../Badge.js";

export type PreviewTarget = "stage" | "audience";

export interface StudioPreviewFrameProps {
  target: PreviewTarget;
  onTargetChange?: (target: PreviewTarget) => void;
  simulatedLabel?: string;
  stageLabel?: string;
  audienceLabel?: string;
  toolbar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared Preview Engine container for Studios.
 * Clearly marks simulated data and supports Stage (16:9) vs Audience (mobile) framing.
 */
export function StudioPreviewFrame({
  target,
  onTargetChange,
  simulatedLabel = "Pré-visualização — Dados simulados",
  stageLabel = "Telão",
  audienceLabel = "Participante",
  toolbar,
  children,
  className,
}: StudioPreviewFrameProps) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-border bg-card text-[11px] font-medium text-muted-foreground"
          >
            {simulatedLabel}
          </Badge>
          {toolbar}
        </div>
        {onTargetChange && (
          <div
            className="inline-flex rounded-lg border border-border bg-card p-0.5"
            role="tablist"
            aria-label="Preview mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={target === "stage"}
              onClick={() => onTargetChange("stage")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                target === "stage"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Monitor className="h-3.5 w-3.5" />
              {stageLabel}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={target === "audience"}
              onClick={() => onTargetChange("audience")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                target === "audience"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Smartphone className="h-3.5 w-3.5" />
              {audienceLabel}
            </button>
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-xl border border-border bg-muted/40 p-4">
        {target === "stage" ? (
          <div className="aspect-video w-full max-w-5xl overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {children}
          </div>
        ) : (
          <div className="flex h-[580px] max-h-full w-full max-w-[340px] flex-col overflow-hidden rounded-[28px] border-4 border-foreground/20 bg-card shadow-lg">
            <div className="mx-auto my-2 h-1 w-14 shrink-0 rounded-full bg-muted-foreground/30" />
            <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
          </div>
        )}
      </div>
    </div>
  );
}
