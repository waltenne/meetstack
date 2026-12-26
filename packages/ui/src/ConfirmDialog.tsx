import React from "react";
import { Dialog, DialogPortal, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription } from "./Dialog.js";
import { Button } from "./Button.js";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}

/**
 * Accessible confirmation dialog built on Dialog with focus trap,
 * scroll lock, keyboard Escape, default/destructive variants,
 * loading/disabled confirm state.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "default",
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const titleId = React.useId();
  const descId = React.useId();

  return (
    <DialogPortal>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle id={titleId}>{title}</DialogTitle>
            {description && (
              <DialogDescription id={descId}>{description}</DialogDescription>
            )}
          </DialogHeader>
          <DialogFooter>
            <div className="flex items-center justify-end gap-2">
              <Button
                variant={variant === "destructive" ? "destructive" : "default"}
                size="sm"
                disabled={loading}
                onClick={() => void onConfirm()}
              >
                {loading ? "..." : confirmLabel}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => onOpenChange(false)}
              >
                {cancelLabel}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DialogPortal>
  );
}