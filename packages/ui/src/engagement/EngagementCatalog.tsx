import * as React from "react";
import { LayoutGrid, List, Plus, Search } from "lucide-react";
import { cn } from "../cn.js";
import { Button } from "../Button.js";
import { Input } from "../Input.js";
import { Badge } from "../Badge.js";

export type CatalogViewMode = "grid" | "table";

export interface EngagementCatalogHeaderProps {
  title: string;
  description?: string;
  createLabel?: string;
  onCreate?: () => void;
  extraActions?: React.ReactNode;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  viewMode?: CatalogViewMode;
  onViewModeChange?: (mode: CatalogViewMode) => void;
  filters?: React.ReactNode;
  metrics?: React.ReactNode;
}

export function EngagementCatalogHeader({
  title,
  description,
  createLabel = "Criar",
  onCreate,
  extraActions,
  searchQuery,
  onSearchChange,
  searchPlaceholder = "Buscar...",
  viewMode,
  onViewModeChange,
  filters,
  metrics,
}: EngagementCatalogHeaderProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {extraActions}
          {onCreate && (
            <Button onClick={onCreate} size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              {createLabel}
            </Button>
          )}
        </div>
      </div>

      {metrics && <div>{metrics}</div>}

      {(onSearchChange || filters || onViewModeChange) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {onSearchChange && (
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="pl-8"
                />
              </div>
            )}
            {filters}
          </div>

          {onViewModeChange && viewMode && (
            <div
              className="inline-flex rounded-lg border border-border bg-card p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => onViewModeChange("grid")}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  viewMode === "grid"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("table")}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  viewMode === "table"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface EngagementResourceCardProps {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusVariant?: "default" | "secondary" | "outline" | "destructive";
  preview?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  onOpen?: () => void;
  className?: string;
}

export function EngagementResourceCard({
  title,
  subtitle,
  statusLabel,
  statusVariant = "secondary",
  preview,
  meta,
  actions,
  onOpen,
  className,
}: EngagementResourceCardProps) {
  return (
    <div
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-all hover:border-primary/40 hover:shadow-sm",
        className,
      )}
    >
      {preview && (
        <div
          onClick={onOpen}
          className={cn(
            "relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-muted/50",
            onOpen && "cursor-pointer",
          )}
        >
          {preview}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {onOpen ? (
              <button
                type="button"
                onClick={onOpen}
                className="block w-full truncate text-left text-sm font-semibold text-foreground transition-colors hover:text-primary"
              >
                {title}
              </button>
            ) : (
              <h3 className="truncate text-sm font-semibold text-foreground">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
          {statusLabel && (
            <Badge variant={statusVariant} className="shrink-0 text-[11px]">
              {statusLabel}
            </Badge>
          )}
        </div>

        {meta && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {meta}
          </div>
        )}

        {actions && (
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export interface EngagementTableColumn<T> {
  key: string;
  header: string;
  className?: string;
  render: (item: T) => React.ReactNode;
}

export interface EngagementResourceTableProps<T> {
  items: T[];
  keyExtractor: (item: T) => string;
  columns: EngagementTableColumn<T>[];
  onRowClick?: (item: T) => void;
  className?: string;
}

export function EngagementResourceTable<T>({
  items,
  keyExtractor,
  columns,
  onRowClick,
  className,
}: EngagementResourceTableProps<T>) {
  return (
    <div
      className={cn(
        "overflow-x-auto rounded-xl border border-border bg-card",
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn("px-4 py-3 font-medium", col.className)}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => (
            <tr
              key={keyExtractor(item)}
              onClick={onRowClick ? () => onRowClick(item) : undefined}
              className={cn(
                "transition-colors hover:bg-muted/30",
                onRowClick && "cursor-pointer",
              )}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn("px-4 py-3 align-middle", col.className)}
                >
                  {col.render(item)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface EngagementEmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EngagementEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EngagementEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button onClick={onAction} size="sm" className="mt-4 gap-1.5">
          <Plus className="h-4 w-4" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
