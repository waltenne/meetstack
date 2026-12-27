import * as React from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./Dialog.js";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { cn } from "./cn.js";

export type ConfigurationDialogSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<ConfigurationDialogSize, string> = {
  sm: "max-w-[540px]",
  md: "max-w-[760px]",
  lg: "max-w-[920px]",
  xl: "max-w-[1080px]",
};

export interface ConfigurationDialogTabItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  content: React.ReactNode;
  disabled?: boolean;
  hasError?: boolean;
  errorCount?: number;
  errorAriaLabel?: string;
  testId?: string;
}

export interface ConfigurationDialogProps {
  fallbackFocusRef?: React.RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  status?: React.ReactNode;
  size?: ConfigurationDialogSize;
  mobileFullscreen?: boolean;
  tabs?: ConfigurationDialogTabItem[];
  activeTab?: string;
  defaultTab?: string;
  onTabChange?: (tabId: string) => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  isDirty?: boolean;
  isSubmitting?: boolean;
  isLoading?: boolean;
  errorMessage?: React.ReactNode;
  successMessage?: React.ReactNode;
  closeLabel?: string;
  loadingLabel?: string;
  tabsAriaLabel?: string;
  discardTitle?: string;
  discardDescription?: string;
  discardConfirmLabel?: string;
  discardCancelLabel?: string;
  testId?: string;
  contentClassName?: string;
  className?: string;
}

/**
 * Canonical centered floating modal for configuration, administration, and editing workflows.
 *
 * Uses existing Radix Dialog + Tabs primitives and semantic design tokens only,
 * supporting all theme families in Light and Dark modes, responsive mobile fullscreen,
 * fixed header/footer with scrollable content, preserved tab state, validation indicators,
 * dirty-state discard guard, double-submit prevention, and reduced motion.
 */
export function ConfigurationDialog({
  open,
  fallbackFocusRef,
  onOpenChange,
  title,
  description,
  icon,
  status,
  size = "lg",
  mobileFullscreen = true,
  tabs,
  activeTab,
  defaultTab,
  onTabChange,
  children,
  footer,
  isDirty = false,
  isSubmitting = false,
  isLoading = false,
  errorMessage,
  successMessage,
  closeLabel = "Fechar",
  loadingLabel = "Carregando...",
  tabsAriaLabel = "Seções de configuração",
  discardTitle = "Descartar alterações não salvas?",
  discardDescription = "Você possui alterações não salvas. Se fechar agora, essas alterações serão perdidas.",
  discardConfirmLabel = "Descartar",
  discardCancelLabel = "Continuar editando",
  testId,
  contentClassName,
  className,
}: ConfigurationDialogProps) {
  const hasTabs = Boolean(tabs && tabs.length > 0);
  const firstTabId = tabs?.[0]?.id;
  const [internalTab, setInternalTab] = React.useState<string>(
    defaultTab ?? firstTabId ?? "",
  );
  const [showDiscardConfirm, setShowDiscardConfirm] = React.useState(false);
  const openerRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
  }, [open]);

  const currentTab = activeTab ?? internalTab;

  React.useEffect(() => {
    if (!hasTabs || !firstTabId) return;
    if (
      activeTab === undefined &&
      !tabs!.some((tab) => tab.id === internalTab)
    ) {
      setInternalTab(defaultTab ?? firstTabId);
    }
  }, [activeTab, defaultTab, firstTabId, hasTabs, internalTab, tabs]);

  const handleTabChange = React.useCallback(
    (nextTab: string) => {
      if (activeTab === undefined) {
        setInternalTab(nextTab);
      }
      onTabChange?.(nextTab);
    },
    [activeTab, onTabChange],
  );

  const requestClose = React.useCallback(() => {
    if (isSubmitting) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onOpenChange(false);
  }, [isDirty, isSubmitting, onOpenChange]);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        onOpenChange(true);
        return;
      }
      requestClose();
    },
    [onOpenChange, requestClose],
  );

  const handleConfirmDiscard = React.useCallback(() => {
    setShowDiscardConfirm(false);
    onOpenChange(false);
  }, [onOpenChange]);

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          data-testid={testId}
          closeLabel={closeLabel}
          onCloseAutoFocus={(event) => {
            const target = openerRef.current?.isConnected
              ? openerRef.current
              : fallbackFocusRef?.current;
            if (target?.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
          onEscapeKeyDown={(event) => {
            if (isSubmitting) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setShowDiscardConfirm(true);
            }
          }}
          onPointerDownOutside={(event) => {
            if (isSubmitting) {
              event.preventDefault();
              return;
            }
            if (isDirty) {
              event.preventDefault();
              setShowDiscardConfirm(true);
            }
          }}
          className={cn(
            "flex flex-col gap-0 overflow-hidden p-0",
            "w-[calc(100vw-2rem)] max-h-[88dvh] rounded-2xl border-border bg-card text-card-foreground shadow-2xl",
            "motion-reduce:transition-none motion-reduce:animate-none",
            mobileFullscreen &&
              "max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0",
            SIZE_CLASSES[size],
            className,
          )}
        >
          {/* Fixed Header */}
          <DialogHeader className="shrink-0 border-b border-border/80 px-6 py-4 pr-12 text-left">
            <div className="flex items-start gap-3">
              {icon && (
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {icon}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-base font-semibold leading-snug tracking-tight text-foreground">
                    {title}
                  </DialogTitle>
                  {status && <div className="shrink-0">{status}</div>}
                </div>
                {description && (
                  <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </DialogDescription>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Optional Feedback Banners */}
          {(errorMessage || successMessage) && (
            <div className="shrink-0 space-y-2 border-b border-border/60 px-6 py-3">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">{errorMessage}</div>
                </div>
              )}
              {successMessage && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">{successMessage}</div>
                </div>
              )}
            </div>
          )}

          {/* Tabbed or Single-Panel Body */}
          {hasTabs ? (
            <Tabs
              value={currentTab}
              onValueChange={handleTabChange}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="shrink-0 border-b border-border/80 bg-muted/20 px-4 py-2 sm:px-6">
                <TabsList
                  aria-label={tabsAriaLabel}
                  className="h-auto w-full justify-start gap-1 overflow-x-auto bg-transparent p-0"
                >
                  {tabs!.map((tab) => {
                    const TabIcon = tab.icon;
                    const showError = tab.hasError || (tab.errorCount ?? 0) > 0;
                    const errorLabel =
                      tab.errorAriaLabel ??
                      (tab.errorCount
                        ? `${tab.errorCount} erro(s)`
                        : "Contém campos inválidos");
                    return (
                      <TabsTrigger
                        key={tab.id}
                        value={tab.id}
                        disabled={tab.disabled}
                        data-testid={tab.testId}
                        className={cn(
                          "shrink-0 gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground",
                          "data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm",
                        )}
                      >
                        {TabIcon && (
                          <TabIcon className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{tab.label}</span>
                        {showError && (
                          <span
                            role="img"
                            aria-label={errorLabel}
                            className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground"
                          >
                            {tab.errorCount ?? "!"}
                          </span>
                        )}
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </div>

              <div
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto px-6 py-5",
                  contentClassName,
                )}
              >
                {isLoading ? (
                  <div className="flex min-h-[160px] items-center justify-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span>{loadingLabel}</span>
                  </div>
                ) : (
                  tabs!.map((tab) => (
                    <TabsContent
                      key={tab.id}
                      value={tab.id}
                      forceMount
                      className="mt-0 focus-visible:outline-none data-[state=inactive]:hidden"
                    >
                      {tab.content}
                    </TabsContent>
                  ))
                )}
              </div>
            </Tabs>
          ) : (
            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto px-6 py-5",
                contentClassName,
              )}
            >
              {isLoading ? (
                <div className="flex min-h-[160px] items-center justify-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  <span>{loadingLabel}</span>
                </div>
              ) : (
                children
              )}
            </div>
          )}

          {/* Fixed Footer */}
          {footer && (
            <div className="shrink-0 border-t border-border/80 bg-muted/20 px-6 py-3.5">
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                {footer}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showDiscardConfirm}
        onOpenChange={setShowDiscardConfirm}
        title={discardTitle}
        description={discardDescription}
        confirmLabel={discardConfirmLabel}
        cancelLabel={discardCancelLabel}
        variant="destructive"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}
