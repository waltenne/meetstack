import React from "react";
import { cn } from "./cn.js";

export interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  htmlFor: string;
  description?: string;
  error?: string;
  required?: boolean;
}

export const FormField = React.forwardRef<HTMLDivElement, FormFieldProps>(
  (
    {
      label,
      htmlFor,
      description,
      error,
      required = false,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const descriptionId = description ? `${htmlFor}-description` : undefined;
    const errorId = error ? `${htmlFor}-error` : undefined;

    return (
      <div ref={ref} className={cn("space-y-1.5", className)} {...props}>
        <label
          htmlFor={htmlFor}
          className="text-sm font-medium leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
        >
          {label}
          {required && (
            <span className="ml-1 text-destructive" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {children}
        {description && !error && (
          <p id={descriptionId} className="text-xs text-muted-foreground">
            {description}
          </p>
        )}
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-destructive"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
FormField.displayName = "FormField";
