import * as React from "react";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Monitor,
  QrCode,
  Square,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "../cn.js";
import { Button } from "../Button.js";
import { Badge } from "../Badge.js";

export interface LiveControlRoomShellProps {
  title: string;
  sessionCode?: string;
  statusLabel?: string;
  isLive?: boolean;
  connected?: boolean;
  participantCount?: number;
  onBack?: () => void;
  backLabel?: string;
  onShare?: () => void;
  onOpenStage?: () => void;
  onEndSession?: () => void;
  endSessionLabel?: string;
  headerActions?: React.ReactNode;
  sidePanel?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Standardized Live Control Room shell for all MeetStack engagement modules.
 */
export function LiveControlRoomShell({
  title,
  sessionCode,
  statusLabel,
  isLive = true,
  connected = true,
  participantCount,
  onBack,
  backLabel = "Voltar",
  onShare,
  onOpenStage,
  onEndSession,
  endSessionLabel = "Encerrar",
  headerActions,
  sidePanel,
  children,
  className,
}: LiveControlRoomShellProps) {
  return (
    <div
      data-testid="live-control-room"
      className={cn(
        "flex h-full min-h-[540px] flex-col overflow-hidden bg-background text-foreground",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 text-card-foreground">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="gap-1.5 px-2 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{backLabel}</span>
            </Button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-foreground">
                {title}
              </h1>
              {statusLabel && (
                <Badge
                  variant={isLive ? "default" : "secondary"}
                  className="shrink-0 text-[11px]"
                >
                  {statusLabel}
                </Badge>
              )}
              {sessionCode && (
                <span className="hidden rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground sm:inline-block">
                  {sessionCode}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-medium",
              connected
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-destructive/10 text-destructive",
            )}
          >
            {connected ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {connected ? "Online" : "Reconectando"}
            </span>
          </span>

          {typeof participantCount === "number" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground">
              <Users className="h-3.5 w-3.5 text-muted-foreground" />
              {participantCount}
            </span>
          )}

          {headerActions}

          {onShare && (
            <Button
              variant="outline"
              size="sm"
              onClick={onShare}
              className="gap-1.5"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">QR Code</span>
            </Button>
          )}

          {onOpenStage && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenStage}
              className="gap-1.5"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Telão</span>
            </Button>
          )}

          {onEndSession && (
            <Button
              variant="destructive"
              size="sm"
              onClick={onEndSession}
              className="gap-1.5"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>{endSessionLabel}</span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="min-w-0 flex-1 overflow-y-auto p-4">{children}</div>
        {sidePanel && (
          <aside className="w-full shrink-0 overflow-y-auto border-t border-border bg-card p-4 lg:w-[340px] lg:border-l lg:border-t-0">
            {sidePanel}
          </aside>
        )}
      </div>
    </div>
  );
}

export interface StageShellProps {
  title?: string;
  sessionCode?: string;
  connected?: boolean;
  topRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Dedicated Stage (Telão) shell with fullscreen toggle and clean HUD framing.
 */
export function StageShell({
  title,
  sessionCode,
  connected = true,
  topRight,
  footer,
  children,
  className,
}: StageShellProps) {
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <div
      data-testid="stage-shell"
      className={cn(
        "flex min-h-screen w-full flex-col bg-background text-foreground",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-4 border-b border-border/60 bg-card/80 px-6 py-3 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-3">
          {title && (
            <h1 className="truncate text-base font-semibold text-foreground">
              {title}
            </h1>
          )}
          {sessionCode && (
            <span className="rounded-md border border-border bg-muted px-2.5 py-0.5 font-mono text-sm font-bold tracking-wider text-foreground">
              {sessionCode}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!connected && (
            <Badge variant="destructive" className="gap-1 text-xs">
              <WifiOff className="h-3 w-3" />
              Reconectando...
            </Badge>
          )}
          {topRight}
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">{children}</main>

      {footer && (
        <footer className="border-t border-border/60 bg-card/80 px-6 py-2.5 text-xs text-muted-foreground">
          {footer}
        </footer>
      )}
    </div>
  );
}

export interface AudienceShellProps {
  title?: string;
  subtitle?: string;
  connected?: boolean;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Mobile-first Audience shell for participant interaction pages.
 */
export function AudienceShell({
  title,
  subtitle,
  connected = true,
  badge,
  footer,
  children,
  className,
}: AudienceShellProps) {
  return (
    <div
      data-testid="audience-shell"
      className={cn(
        "flex min-h-screen w-full flex-col bg-background text-foreground",
        className,
      )}
    >
      {(title || badge || !connected) && (
        <header className="sticky top-0 z-10 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2">
            <div className="min-w-0">
              {title && (
                <h1 className="truncate text-sm font-semibold text-foreground">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="truncate text-xs text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!connected && (
                <Badge variant="destructive" className="text-[11px]">
                  Offline
                </Badge>
              )}
              {badge}
            </div>
          </div>
        </header>
      )}

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-5">
        {children}
      </main>

      {footer && (
        <footer className="border-t border-border bg-card/60 px-4 py-3 text-center text-xs text-muted-foreground">
          {footer}
        </footer>
      )}
    </div>
  );
}
