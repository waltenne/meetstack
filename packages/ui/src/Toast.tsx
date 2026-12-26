import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  X,
  AlertTriangle,
} from "lucide-react";
import { cn } from "./cn.js";

export const toastVariants = cva(
  "pointer-events-auto relative flex w-full items-start gap-3 rounded-lg border p-4 shadow-lg transition-all",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        success: "border-success/40 bg-success/10 text-foreground",
        warning: "border-warning/40 bg-warning/10 text-foreground",
        error: "border-destructive/40 bg-destructive/10 text-foreground",
        info: "border-info/40 bg-info/10 text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface ToastProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof toastVariants> {
  title?: string;
  description?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}

const variantIcons = {
  default: null,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Info,
} as const;

export const Toast = React.forwardRef<HTMLDivElement, ToastProps>(
  (
    {
      className,
      variant = "default",
      title,
      description,
      onDismiss,
      dismissLabel = "Dismiss notification",
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedVariant = variant ?? "default";
    const Icon = variantIcons[resolvedVariant];
    const role =
      resolvedVariant === "error" || resolvedVariant === "warning"
        ? "alert"
        : "status";
    const ariaLive = resolvedVariant === "error" ? "assertive" : "polite";

    return (
      <div
        ref={ref}
        role={role}
        aria-live={ariaLive}
        className={cn(toastVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        {Icon && (
          <Icon
            aria-hidden="true"
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              resolvedVariant === "success" && "text-success",
              resolvedVariant === "warning" && "text-warning",
              resolvedVariant === "error" && "text-destructive",
              resolvedVariant === "info" && "text-info",
            )}
          />
        )}
        <div className="flex-1 space-y-1 text-sm">
          {title && <div className="font-semibold leading-none">{title}</div>}
          {description && (
            <div className="text-muted-foreground">{description}</div>
          )}
          {children}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  },
);
Toast.displayName = "Toast";

export const ToastContainer = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2",
      className,
    )}
    {...props}
  />
));
ToastContainer.displayName = "ToastContainer";
