import * as React from "react";
import { X } from "lucide-react";
import { cn } from "../cn.js";
import { useModalFocus } from "./useModalFocus.js";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  side?: "right" | "left";
  size?: "sm" | "md" | "lg";
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<SheetProps["size"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-xl",
};

/**
 * Slide-over side panel for secondary settings, moderation, filters, and details.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  size = "md",
  footer,
  children,
}: SheetProps) {
  const titleId = React.useId();
  const descId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);

  useModalFocus({
    open,
    containerRef,
    initialFocusRef: closeRef,
    onClose: () => onOpenChange(false),
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={() => onOpenChange(false)}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className={cn(
          "flex h-full w-full flex-col border-border bg-card text-card-foreground shadow-2xl focus:outline-none",
          SIZE_CLASSES[size],
          side === "right" ? "ml-auto border-l" : "mr-auto border-r",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div className="min-w-0 pr-3">
            <h2
              id={titleId}
              className="truncate text-base font-semibold text-foreground"
            >
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-0.5 text-xs text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
