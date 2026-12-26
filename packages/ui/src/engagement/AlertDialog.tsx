import * as React from "react";
import { cn } from "../cn.js";
import { Button } from "../Button.js";
import { useModalFocus } from "./useModalFocus.js";

export interface AlertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "default";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

/**
 * Accessible confirmation dialog for irreversible or destructive actions.
 */
export function AlertDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "danger",
  loading = false,
  onConfirm,
}: AlertDialogProps) {
  const titleId = React.useId();
  const descId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const cancelRef = React.useRef<HTMLButtonElement>(null);

  useModalFocus({
    open,
    containerRef,
    initialFocusRef: cancelRef,
    onClose: () => onOpenChange(false),
    closeDisabled: loading,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClick={() => {
        if (!loading) onOpenChange(false);
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className={cn(
          "w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xl focus:outline-none",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id={titleId}
          className="text-base font-semibold text-foreground"
        >
          {title}
        </h2>
        <p
          id={descId}
          className="mt-2 text-sm text-muted-foreground"
        >
          {description}
        </p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <Button
            ref={cancelRef}
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "destructive" : "default"}
            size="sm"
            disabled={loading}
            onClick={() => void onConfirm()}
          >
            {loading ? "..." : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
