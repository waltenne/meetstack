import React from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Badge, Button, cn, Select } from "@meetstack/ui";
import type { SettingsScope } from "@meetstack/contracts";
import type { SaveStatus } from "../../context/UserPreferencesContext.js";

export function SettingsScopeBadge({ scope }: { scope: SettingsScope }) {
  const { t } = useTranslation("settings");
  const styles: Record<SettingsScope, string> = {
    USER: "bg-primary/10 text-primary border-primary/20",
    WORKSPACE: "bg-sky-500/10 text-sky-500 border-sky-500/20",
    SYSTEM: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    RUNTIME: "bg-muted text-muted-foreground border-border",
  };
  const labels: Record<SettingsScope, string> = {
    USER: t("settings:scopes.USER", "Pessoal"),
    WORKSPACE: t("settings:scopes.WORKSPACE", "Workspace"),
    SYSTEM: t("settings:scopes.SYSTEM", "Sistema"),
    RUNTIME: t("settings:scopes.RUNTIME", "Runtime"),
  };

  return (
    <Badge
      variant="outline"
      className={cn("text-[10px] font-medium px-1.5 py-0", styles[scope])}
    >
      {labels[scope]}
    </Badge>
  );
}

export function SettingsSaveIndicator({ status }: { status: SaveStatus }) {
  const { t } = useTranslation("settings");
  if (status === "idle") return null;

  return (
    <div
      data-testid="settings-save-indicator"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-opacity duration-200",
        status === "saving" &&
          "bg-muted/60 text-muted-foreground border-border",
        status === "saved" &&
          "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        status === "error" && "bg-rose-500/10 text-rose-500 border-rose-500/20",
      )}
    >
      {status === "saving" && <Loader2 className="w-3 h-3 animate-spin" />}
      {status === "saved" && <Check className="w-3 h-3" />}
      {status === "error" && <AlertCircle className="w-3 h-3" />}
      <span>
        {status === "saving"
          ? t("settings:saveStatus.saving", "Salvando...")
          : status === "saved"
            ? t("settings:saveStatus.saved", "Salvo")
            : t("settings:saveStatus.error", "Falha ao salvar")}
      </span>
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  scope,
  children,
}: {
  title: string;
  description?: string;
  scope?: SettingsScope;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="pb-2 border-b border-border/60">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {scope && <SettingsScopeBadge scope={scope} />}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="divide-y divide-border/50 rounded-xl border border-border bg-card/50">
        {children}
      </div>
    </section>
  );
}

export function SettingsRow({
  settingKey,
  highlighted,
  title,
  description,
  scope,
  children,
}: {
  settingKey?: string;
  highlighted?: boolean;
  title: string;
  description?: string;
  scope?: SettingsScope;
  children?: React.ReactNode;
}) {
  return (
    <div
      id={settingKey ? `setting-${settingKey}` : undefined}
      data-testid={settingKey ? `setting-row-${settingKey}` : undefined}
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 transition-colors duration-200",
        highlighted && "bg-primary/10 ring-1 ring-inset ring-primary/40",
      )}
      style={{
        paddingTop: "var(--settings-row-py, 0.875rem)",
        paddingBottom: "var(--settings-row-py, 0.875rem)",
      }}
    >
      <div className="space-y-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{title}</span>
          {scope && <SettingsScopeBadge scope={scope} />}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {children ? (
        <div className="shrink-0 flex items-center">{children}</div>
      ) : null}
    </div>
  );
}

export function getSettingsPaginationRange(
  page: number,
  totalPages: number,
  totalItems: number,
  pageSize: number,
): { safePage: number; safeTotalPages: number; start: number; end: number } {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const safePageSize = Math.max(1, pageSize);
  return {
    safePage,
    safeTotalPages,
    start:
      totalItems === 0
        ? 0
        : Math.min(totalItems, (safePage - 1) * safePageSize + 1),
    end: Math.min(totalItems, safePage * safePageSize),
  };
}

export function SettingsPagination({
  page,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  onPageSizeChange,
  hideWhenSinglePage = false,
  className,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (nextSize: number) => void;
  hideWhenSinglePage?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("settings");
  if (totalItems === 0 || (hideWhenSinglePage && totalPages <= 1)) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const rangeStart =
    typeof totalItems === "number" && typeof pageSize === "number"
      ? getSettingsPaginationRange(page, totalPages, totalItems, pageSize).start
      : undefined;
  const rangeEnd =
    typeof totalItems === "number" && typeof pageSize === "number"
      ? getSettingsPaginationRange(page, totalPages, totalItems, pageSize).end
      : undefined;

  return (
    <div
      data-testid="settings-pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs text-muted-foreground",
        className,
      )}
    >
      <span className="tabular-nums" aria-live="polite" aria-atomic="true">
        {typeof totalItems === "number" && typeof pageSize === "number"
          ? t(
              "settings:pagination.showing",
              "Exibindo {{start}}–{{end}} de {{total}}",
              {
                start: rangeStart,
                end: rangeEnd,
                total: totalItems,
              },
            )
          : t("settings:pagination.pageOf", "Página {{page}} de {{total}}", {
              page: safePage,
              total: safeTotalPages,
            })}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange && typeof pageSize === "number" && (
          <label className="flex items-center gap-1.5">
            <span>{t("settings:pagination.perPage", "Por página")}</span>
            <Select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              data-testid="settings-pagination-size"
              aria-label={t("settings:pagination.perPage", "Por página")}
              className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </label>
        )}
        <span className="tabular-nums">
          {t("settings:pagination.pageOf", "Página {{page}} de {{total}}", {
            page: safePage,
            total: safeTotalPages,
          })}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            aria-label={t("settings:pagination.first", "Primeira página")}
            data-testid="settings-pagination-first"
          >
            <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            aria-label={t("settings:pagination.previous", "Página anterior")}
            data-testid="settings-pagination-prev"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            disabled={safePage >= safeTotalPages}
            onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
            aria-label={t("settings:pagination.next", "Próxima página")}
            data-testid="settings-pagination-next"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 w-7 p-0"
            disabled={safePage >= safeTotalPages}
            onClick={() => onPageChange(safeTotalPages)}
            aria-label={t("settings:pagination.last", "Última página")}
            data-testid="settings-pagination-last"
          >
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
