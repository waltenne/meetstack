import React from "react";
import { cn } from "./cn.js";

export interface LoadingStateProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  description?: string;
  variant?: "compact" | "inline" | "fullscreen";
  size?: "sm" | "md" | "lg";
  rows?: number;
}

/**
 * Canonical loading state component alongside EmptyState and ErrorState,
 * supporting compact/inline/fullscreen variants and accessible status/aria-live.
 */
export const LoadingState = React.forwardRef<HTMLDivElement, LoadingStateProps>(
  (
    {
      className,
      label,
      description,
      variant = "compact",
      size = "md",
      rows,
      ...props
    },
    ref,
  ) => {
    const VARIANT_STYLES = {
      compact: "rounded-lg border border-dashed border-border bg-card/50 p-4",
      inline:
        "flex items-center gap-2 rounded-md border border-border bg-card/50 px-3 py-1.5 text-sm",
      fullscreen: "rounded-lg border border-border bg-card p-6",
    };

    const SIZE_STYLES = {
      sm: "h-16 py-3 text-sm",
      md: "h-20 py-4 text-base",
      lg: "h-24 py-6 text-lg",
    };

    const variantStyle = VARIANT_STYLES[variant];
    const sizeStyle = SIZE_STYLES[size];

    return (
      <div
        ref={ref}
        role="status"
        aria-busy="true"
        className={cn(
          "flex flex-col items-center justify-center gap-2",
          variantStyle,
          sizeStyle,
          className,
        )}
        {...props}
      >
        {label && (
          <h3 className="text-sm font-medium text-foreground">{label}</h3>
        )}
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
        {rows !== undefined ? (
          <span className="sr-only">{rows} skeleton rows</span>
        ) : (
          <span className="sr-only">spinner skeleton</span>
        )}
      </div>
    );
  },
);
LoadingState.displayName = "LoadingState";
