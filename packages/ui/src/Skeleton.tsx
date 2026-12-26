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
