import React from "react";
import { cn } from "./cn.js";

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

export const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={cn(
          "animate-pulse rounded-md bg-muted motion-reduce:animate-none",
          className,
        )}
        {...props}
      />
    );
  },
);
Skeleton.displayName = "Skeleton";

export interface LoadingStateProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  rows?: number;
}

export const LoadingState = React.forwardRef<HTMLDivElement, LoadingStateProps>(
  ({ className, label = "Loading...", rows = 3, ...props }, ref) => {
    return (
      <div
        ref={ref}
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={cn("space-y-3", className)}
        {...props}
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: rows }).map((_, idx) => (
          <Skeleton
            key={idx}
            className={cn("h-4 w-full", idx === rows - 1 && "w-3/4")}
          />
        ))}
      </div>
    );
  },
);
LoadingState.displayName = "LoadingState";
