import * as React from "react";
import {
  ArrowLeft,
  Check,
  AlertCircle,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  UploadCloud,
} from "lucide-react";
import { cn } from "../cn.js";
import { Button } from "../Button.js";
import { Badge } from "../Badge.js";
import { AlertDialog } from "./AlertDialog.js";

export type StudioSaveState =
  "idle" | "pending" | "saving" | "saved" | "error" | "conflict";

const DEFAULT_SAVE_LABELS: Record<StudioSaveState, string> = {
  idle: "",
  pending: "Alterações pendentes",
  saving: "Salvando...",
  saved: "Salvo",
  error: "Falha ao salvar",
  conflict: "Conflito de edição",
};

export interface StudioSaveIndicatorProps {
  saveState: StudioSaveState;
  saveLabels?: Partial<Record<StudioSaveState, string>>;
  className?: string;
}

export function StudioSaveIndicator({
  saveState,
  saveLabels,
  className,
}: StudioSaveIndicatorProps) {
  if (saveState === "idle") return null;
  const mergedSaveLabels = { ...DEFAULT_SAVE_LABELS, ...saveLabels };

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "hidden items-center gap-1.5 text-xs md:inline-flex",
        saveState === "error" || saveState === "conflict"
          ? "text-destructive"
          : saveState === "saving"
            ? "text-amber-600 dark:text-amber-400"
            : "text-muted-foreground",
        className,
      )}
    >
      {saveState === "saving" && (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      )}
      {saveState === "saved" && (
        <Check className="h-3.5 w-3.5 text-emerald-500" />
      )}
      {(saveState === "error" || saveState === "conflict") && (
        <AlertCircle className="h-3.5 w-3.5" />
      )}
      {mergedSaveLabels[saveState]}
    </span>
  );
}

export interface StudioHeaderProps {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  saveState?: StudioSaveState;
  saveLabels?: Partial<Record<StudioSaveState, string>>;
  onBack?: () => void;
  backLabel?: string;
  onSave?: () => void;
  saveLabel?: string;
  onPublish?: () => void;
  publishLabel?: string;
  onRunSession?: () => void;
  runSessionLabel?: string;
  extraActions?: React.ReactNode;
}

export function StudioHeader({
  title,
  subtitle,
  statusLabel,
  saveState = "idle",
  saveLabels,
  onBack,
  backLabel = "Voltar",
  onSave,
  saveLabel = "Salvar",
  onPublish,
  publishLabel = "Publicar",
  onRunSession,
  runSessionLabel = "Iniciar sessão",
  extraActions,
}: StudioHeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 text-card-foreground">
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
              <Badge variant="secondary" className="shrink-0 text-[11px]">
                {statusLabel}
              </Badge>
            )}
          </div>
          {subtitle && (
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <StudioSaveIndicator saveState={saveState} saveLabels={saveLabels} />
        {extraActions}
        {onSave && (
          <Button variant="outline" size="sm" onClick={onSave}>
            {saveLabel}
          </Button>
        )}
        {onPublish && (
          <Button
            variant="outline"
            size="sm"
            onClick={onPublish}
            className="gap-1.5"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{publishLabel}</span>
          </Button>
        )}
        {onRunSession && (
          <Button size="sm" onClick={onRunSession} className="gap-1.5">
            <Play className="h-3.5 w-3.5" />
            <span>{runSessionLabel}</span>
          </Button>
        )}
      </div>
    </header>
  );
}

export interface StudioToolbarProps {
  children: React.ReactNode;
  className?: string;
}

export function StudioToolbar({ children, className }: StudioToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/80 px-4 py-2 text-xs",
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface StudioUnsavedChangesGuardProps {
  hasUnsavedChanges: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
  title?: string;
  description?: string;
  discardLabel?: string;
  stayLabel?: string;
}

export function StudioUnsavedChangesGuard({
  hasUnsavedChanges,
  open,
  onOpenChange,
  onDiscard,
  title = "Alterações não salvas",
  description = "Você tem alterações pendentes que ainda não foram salvas. Deseja sair e descartá-las?",
  discardLabel = "Descartar e sair",
  stayLabel = "Continuar editando",
}: StudioUnsavedChangesGuardProps) {
  React.useEffect(() => {
    if (!hasUnsavedChanges || typeof window === "undefined") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={discardLabel}
      cancelLabel={stayLabel}
      variant="warning"
      onConfirm={() => {
        onOpenChange(false);
        onDiscard();
      }}
    />
  );
}

export interface StudioShellProps {
  header: React.ReactNode;
  toolbar?: React.ReactNode;
  sidebar?: React.ReactNode;
  canvas: React.ReactNode;
  inspector?: React.ReactNode;
  footer?: React.ReactNode;
  sidebarTitle?: string;
  inspectorTitle?: string;
  defaultSidebarWidth?: number;
  defaultInspectorWidth?: number;
  immersive?: boolean;
  className?: string;
}

/**
 * MeetStack Studio Experience shell:
 * - Left contextual navigation (~18% on desktop, collapsible & resizable)
 * - Dominant center canvas (~57% on desktop)
 * - Right inspector (~25% on desktop, collapsible & resizable)
 * - Automatically hides global dashboard sidebar when `immersive` is true
 */
export function StudioShell({
  header,
  toolbar,
  sidebar,
  canvas,
  inspector,
  footer,
  sidebarTitle = "Conteúdo",
  inspectorTitle = "Propriedades",
  defaultSidebarWidth = 260,
  defaultInspectorWidth = 340,
  immersive = true,
  className,
}: StudioShellProps) {
  const [leftOpen, setLeftOpen] = React.useState(true);
  const [rightOpen, setRightOpen] = React.useState(true);
  const [sidebarWidth, setSidebarWidth] = React.useState(defaultSidebarWidth);
  const [inspectorWidth, setInspectorWidth] = React.useState(
    defaultInspectorWidth,
  );
  const [mobileTab, setMobileTab] = React.useState<
    "sidebar" | "canvas" | "inspector"
  >("canvas");

  React.useEffect(() => {
    if (!immersive || typeof document === "undefined") return;
    const root = document.documentElement;
    const prev = root.dataset.studioImmersive;
    root.dataset.studioImmersive = "true";
    window.dispatchEvent(
      new CustomEvent("meetstack:studio-immersive", { detail: true }),
    );
    return () => {
      if (prev) {
        root.dataset.studioImmersive = prev;
      } else {
        delete root.dataset.studioImmersive;
      }
      window.dispatchEvent(
        new CustomEvent("meetstack:studio-immersive", { detail: false }),
      );
    };
  }, [immersive]);

  const startResize = (side: "left" | "right", startX: number) => {
    const initial = side === "left" ? sidebarWidth : inspectorWidth;
    const onMove = (e: PointerEvent) => {
      const delta = e.clientX - startX;
      if (side === "left") {
        setSidebarWidth(Math.min(420, Math.max(180, initial + delta)));
      } else {
        setInspectorWidth(Math.min(520, Math.max(240, initial - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      data-testid="studio-shell"
      className={cn(
        "flex min-h-[540px] flex-col overflow-hidden bg-background text-foreground",
        immersive ? "h-screen" : "h-[calc(100vh-3.5rem)]",
        className,
      )}
    >
      {header}
      {toolbar}

      {/* Mobile switcher */}
      <div className="flex border-b border-border bg-card px-2 py-1.5 lg:hidden">
        {sidebar && (
          <button
            type="button"
            onClick={() => setMobileTab("sidebar")}
            className={cn(
              "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              mobileTab === "sidebar"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {sidebarTitle}
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileTab("canvas")}
          className={cn(
            "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
            mobileTab === "canvas"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Canvas
        </button>
        {inspector && (
          <button
            type="button"
            onClick={() => setMobileTab("inspector")}
            className={cn(
              "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              mobileTab === "inspector"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {inspectorTitle}
          </button>
        )}
      </div>

      {/* Main 3-pane workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebar && (
          <>
            <aside
              data-testid="studio-sidebar"
              style={
                leftOpen
                  ? ({
                      "--studio-sidebar-w": `${sidebarWidth}px`,
                    } as React.CSSProperties)
                  : undefined
              }
              className={cn(
                "shrink-0 flex-col border-r border-border bg-card text-card-foreground",
                "lg:flex",
                leftOpen ? "lg:w-[var(--studio-sidebar-w)]" : "lg:w-10",
                mobileTab === "sidebar" ? "flex w-full" : "hidden",
              )}
            >
              <div className="hidden h-9 items-center justify-between border-b border-border/70 px-2.5 lg:flex">
                {leftOpen && (
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {sidebarTitle}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setLeftOpen((v) => !v)}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  aria-label={leftOpen ? "Collapse sidebar" : "Expand sidebar"}
                  aria-expanded={leftOpen}
                >
                  {leftOpen ? (
                    <PanelLeftClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              {(leftOpen || mobileTab === "sidebar") && (
                <div className="flex-1 overflow-y-auto p-3">{sidebar}</div>
              )}
            </aside>
            {leftOpen && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize sidebar"
                tabIndex={0}
                onPointerDown={(e) => startResize("left", e.clientX)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight")
                    setSidebarWidth((w) => Math.min(420, w + 16));
                  if (e.key === "ArrowLeft")
                    setSidebarWidth((w) => Math.max(180, w - 16));
                }}
                className="hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-primary/40 focus:bg-primary/60 focus:outline-none lg:block"
              />
            )}
          </>
        )}

        <main
          data-testid="studio-canvas"
          className={cn(
            "min-w-0 flex-1 flex-col overflow-y-auto bg-muted/25 p-4 lg:flex",
            mobileTab === "canvas" ? "flex" : "hidden",
          )}
        >
          {canvas}
        </main>

        {inspector && (
          <>
            {rightOpen && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize inspector"
                tabIndex={0}
                onPointerDown={(e) => startResize("right", e.clientX)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft")
                    setInspectorWidth((w) => Math.min(520, w + 16));
                  if (e.key === "ArrowRight")
                    setInspectorWidth((w) => Math.max(240, w - 16));
                }}
                className="hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-primary/40 focus:bg-primary/60 focus:outline-none lg:block"
              />
            )}
            <aside
              data-testid="studio-inspector"
              style={
                rightOpen
                  ? ({
                      "--studio-inspector-w": `${inspectorWidth}px`,
                    } as React.CSSProperties)
                  : undefined
              }
              className={cn(
                "shrink-0 flex-col border-l border-border bg-card text-card-foreground",
                "lg:flex",
                rightOpen ? "lg:w-[var(--studio-inspector-w)]" : "lg:w-10",
                mobileTab === "inspector" ? "flex w-full" : "hidden",
              )}
            >
              <div className="hidden h-9 items-center justify-between border-b border-border/70 px-2.5 lg:flex">
                <button
                  type="button"
                  onClick={() => setRightOpen((v) => !v)}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  aria-label={
                    rightOpen ? "Collapse inspector" : "Expand inspector"
                  }
                  aria-expanded={rightOpen}
                >
                  {rightOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                </button>
                {rightOpen && (
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {inspectorTitle}
                  </span>
                )}
              </div>
              {(rightOpen || mobileTab === "inspector") && (
                <div className="flex-1 overflow-y-auto p-4">{inspector}</div>
              )}
            </aside>
          </>
        )}
      </div>

      {footer && (
        <footer className="flex h-8 shrink-0 items-center justify-between border-t border-border bg-card px-4 text-xs text-muted-foreground">
          {footer}
        </footer>
      )}
    </div>
  );
}
