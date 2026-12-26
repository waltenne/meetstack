import React from "react";
import { Button } from "@meetstack/ui";

export type ErrorBoundaryKind = "render" | "chunk" | "async" | "unknown";

export function classifyError(error: Error): ErrorBoundaryKind {
  const msg = error?.message || "";
  if (
    error?.name === "ChunkLoadError" ||
    /Loading chunk .* failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
      msg,
    )
  ) {
    return "chunk";
  }
  if (/network|fetch|timeout|abort/i.test(msg)) {
    return "async";
  }
  return "render";
}

interface BoundaryProps {
  children: React.ReactNode;
  scope?: string;
  maxRetries?: number;
  fallback?: (args: {
    error: Error;
    kind: ErrorBoundaryKind;
    retryCount: number;
    canRetry: boolean;
    reset: () => void;
  }) => React.ReactNode;
}

interface BoundaryState {
  hasError: boolean;
  error: Error | null;
  kind: ErrorBoundaryKind;
  retryCount: number;
}

const MAX_DEFAULT_RETRIES = 2;

export class AppErrorBoundary extends React.Component<
  BoundaryProps,
  BoundaryState
> {
  state: BoundaryState = {
    hasError: false,
    error: null,
    kind: "unknown",
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return {
      hasError: true,
      error,
      kind: classifyError(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const scope = this.props.scope || "app";
    const kind = classifyError(error);
    console.error("[meetstack:error-boundary]", {
      scope,
      kind,
      name: error.name,
      message: error.message,
      componentStack: info.componentStack?.slice(0, 500),
    });
  }

  handleReset = (): void => {
    const maxRetries = this.props.maxRetries ?? MAX_DEFAULT_RETRIES;
    if (this.state.retryCount >= maxRetries) {
      return;
    }
    this.setState((prev) => ({
      hasError: false,
      error: null,
      kind: "unknown",
      retryCount: prev.retryCount + 1,
    }));
  };

  render(): React.ReactNode {
    if (!this.state.hasError || !this.state.error) {
      return this.props.children;
    }
    const maxRetries = this.props.maxRetries ?? MAX_DEFAULT_RETRIES;
    const canRetry = this.state.retryCount < maxRetries;
    if (this.props.fallback) {
      return this.props.fallback({
        error: this.state.error,
        kind: this.state.kind,
        retryCount: this.state.retryCount,
        canRetry,
        reset: this.handleReset,
      });
    }
    const isChunk = this.state.kind === "chunk";
    return (
      <div
        role="alert"
        className="min-h-screen flex items-center justify-center bg-background text-foreground p-6"
      >
        <div className="max-w-md w-full rounded-xl border border-border bg-card p-6 space-y-4 shadow-sm">
          <h1 className="text-lg font-semibold">
            {isChunk ? "Application update required" : "Something went wrong"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isChunk
              ? "A required module could not be loaded. Try again or reload the page."
              : "An unexpected error occurred in the application shell."}
          </p>
          <div className="flex gap-2">
            {canRetry && (
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={this.handleReset}
                className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium focus-visible:ring-offset-0"
              >
                Try again
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 rounded-md border border-border text-sm font-medium focus-visible:ring-offset-0"
            >
              Reload page
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

export class ModuleErrorBoundary extends React.Component<
  BoundaryProps & { moduleId: string },
  BoundaryState
> {
  state: BoundaryState = {
    hasError: false,
    error: null,
    kind: "unknown",
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return {
      hasError: true,
      error,
      kind: classifyError(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[meetstack:module-error-boundary]", {
      moduleId: this.props.moduleId,
      kind: classifyError(error),
      name: error.name,
      message: error.message,
      componentStack: info.componentStack?.slice(0, 500),
    });
  }

  handleReset = (): void => {
    const maxRetries = this.props.maxRetries ?? MAX_DEFAULT_RETRIES;
    if (this.state.retryCount >= maxRetries) {
      return;
    }
    this.setState((prev) => ({
      hasError: false,
      error: null,
      kind: "unknown",
      retryCount: prev.retryCount + 1,
    }));
  };

  render(): React.ReactNode {
    if (!this.state.hasError || !this.state.error) {
      return this.props.children;
    }
    const maxRetries = this.props.maxRetries ?? MAX_DEFAULT_RETRIES;
    const canRetry = this.state.retryCount < maxRetries;
    if (this.props.fallback) {
      return this.props.fallback({
        error: this.state.error,
        kind: this.state.kind,
        retryCount: this.state.retryCount,
        canRetry,
        reset: this.handleReset,
      });
    }
    return (
      <div
        role="alert"
        className="m-4 rounded-xl border border-border bg-card p-5 space-y-3"
      >
        <h2 className="text-base font-semibold">
          {this.state.kind === "chunk"
            ? "Module failed to load"
            : "Module error"}
        </h2>
        <p className="text-sm text-muted-foreground">
          The <span className="font-mono">{this.props.moduleId}</span> module
          encountered an error. Other parts of MeetStack remain available.
        </p>
        <div className="flex gap-2">
          {canRetry && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={this.handleReset}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium focus-visible:ring-offset-0"
            >
              Retry module
            </Button>
          )}
        </div>
      </div>
    );
  }
}
