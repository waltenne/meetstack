import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Layers3,
  Lock,
  Search,
  Settings2,
  Zap,
} from "lucide-react";
import { Badge, Button, Card, Input, cn, Select } from "@meetstack/ui";
import type {
  AdminFeatureSummary,
  AvailabilityMode,
  FeatureKind,
  LifecycleStatus,
} from "@meetstack/contracts";
import {
  AVAILABILITY_MODES,
  LIFECYCLE_STATUSES,
  filterDomainTree,
  type ModuleDomainFilters,
  type ModuleDomainId,
} from "../../lib/module-domains.js";

const KIND_OPTIONS: FeatureKind[] = [
  "module",
  "submodule",
  "feature",
  "operation",
];

const DOMAIN_COPY: Record<ModuleDomainId, { pt: string; en: string }> = {
  "live-engagement": { pt: "Engajamento ao vivo", en: "Live engagement" },
  business: { pt: "Negócios", en: "Business" },
  platform: { pt: "Plataforma", en: "Platform" },
  "system-core": { pt: "Núcleo do sistema", en: "System core" },
};

export function ModuleDomainTab({
  domainId,
  modules,
  saving,
  onOpenDetails,
  onAvailabilityChange,
}: {
  domainId: ModuleDomainId;
  modules: AdminFeatureSummary[];
  saving?: boolean;
  onOpenDetails: (summary: AdminFeatureSummary) => void;
  onAvailabilityChange: (
    summary: AdminFeatureSummary,
    nextMode: AvailabilityMode,
  ) => void;
}) {
  const { t, i18n } = useTranslation("settings");
  const [filters, setFilters] = useState<ModuleDomainFilters>({});
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;
  const result = useMemo(
    () => filterDomainTree(modules, filters),
    [modules, filters],
  );
  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, AdminFeatureSummary[]>();
    const visibleKeys = new Set(
      result.visibleModules.map((summary) => summary.definition.key),
    );
    for (const summary of result.visibleModules) {
      const candidateParent = summary.definition.parentKey;
      const parent =
        candidateParent && visibleKeys.has(candidateParent)
          ? candidateParent
          : null;
      map.set(parent, [...(map.get(parent) ?? []), summary]);
    }
    return map;
  }, [result.visibleModules]);
  const forcedExpanded = new Set(result.forcedExpandedKeys);
  const isFiltering = Object.values(filters).some((value) =>
    Boolean(value && value !== "ALL"),
  );
  const domainTitle = t(
    `settings:modules.domains.${domainId}.title`,
    isPortuguese ? DOMAIN_COPY[domainId].pt : DOMAIN_COPY[domainId].en,
  );
  const domainDescription = t(
    `settings:modules.domains.${domainId}.description`,
    isPortuguese
      ? "Gerencie disponibilidade, maturidade e impacto das capacidades deste domínio."
      : "Manage availability, maturity, and impact for this domain's capabilities.",
  );

  const setFilter = <K extends keyof ModuleDomainFilters>(
    key: K,
    value: ModuleDomainFilters[K],
  ) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const clearFilters = () => setFilters({});
  const expandAll = () => {
    setExpandedKeys(
      Object.fromEntries(
        modules
          .filter((summary) =>
            modules.some(
              (item) => item.definition.parentKey === summary.definition.key,
            ),
          )
          .map((summary) => [summary.definition.key, true]),
      ),
    );
  };
  const collapseAll = () => setExpandedKeys({});

  const modeLabel = (mode: string) => t(`settings:modules.modes.${mode}`, mode);
  const lifecycleLabel = (status: string) =>
    t(`settings:modules.lifecycleStatuses.${status}`, status);
  const kindLabel = (kind: string) => t(`settings:modules.kinds.${kind}`, kind);

  const renderNodes = (
    parentKey: string | null,
    depth = 0,
  ): React.ReactNode[] => {
    const nodes = childrenByParent.get(parentKey) ?? [];
    return nodes.flatMap((summary) => {
      const key = summary.definition.key;
      const children = childrenByParent.get(key) ?? [];
      const hasChildren = children.length > 0;
      const expanded = Boolean(expandedKeys[key]) || forcedExpanded.has(key);
      const configuredMode = summary.configuration.availabilityMode;
      const effectiveDiffers =
        configuredMode !== summary.effectiveDecision.availabilityMode ||
        !summary.effectiveDecision.allowed;
      const lifecycle =
        summary.configuration.lifecycleStatus ??
        summary.definition.lifecycleStatus;
      const Icon =
        summary.definition.kind === "module"
          ? Layers3
          : summary.definition.kind === "operation"
            ? Zap
            : summary.definition.kind === "feature"
              ? CircleDot
              : Boxes;
      const row = (
        <div
          key={key}
          data-testid={`module-row-${key}`}
          className={cn(
            "rounded-lg border border-border/70 bg-card/70 p-3 transition-colors hover:border-primary/40 sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-3",
            depth > 0 &&
              "sm:ml-4 sm:border-l sm:border-border/70 sm:rounded-l-none",
          )}
          style={{ marginLeft: depth > 0 ? undefined : undefined }}
        >
          <div className="flex min-w-0 flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,1fr)_8rem_10.5rem_auto] sm:items-center sm:gap-3">
            <div className="flex min-w-0 items-start gap-2">
              {hasChildren ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={
                    expanded
                      ? t("common:collapse", "Recolher")
                      : t("common:expand", "Expandir")
                  }
                  onClick={() =>
                    setExpandedKeys((current) => ({
                      ...current,
                      [key]: !current[key],
                    }))
                  }
                  className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {expanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
              ) : (
                <span className="w-5 shrink-0" aria-hidden="true" />
              )}
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="break-words text-sm font-semibold text-foreground">
                    {summary.definition.name}
                  </span>
                  {hasChildren && (
                    <Badge variant="outline" className="text-[10px]">
                      {children.length}
                    </Badge>
                  )}
                  {summary.definition.isSystemCritical && (
                    <Badge
                      variant="outline"
                      className="gap-1 border-primary/30 bg-primary/10 text-[10px] text-primary"
                    >
                      <Lock className="h-2.5 w-2.5" />
                      {t("settings:modules.critical", "Crítico")}
                    </Badge>
                  )}
                  {summary.workspaceOverrides.length > 0 && (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-primary"
                    >
                      {t("settings:modules.override", "Override")}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {summary.definition.description}
                </p>
                {summary.activeSessionsCount > 0 && (
                  <Badge
                    variant="outline"
                    className="mt-1.5 border-emerald-500/30 text-[10px] text-emerald-600 dark:text-emerald-400"
                  >
                    {t("settings:modules.activeSessions", {
                      count: summary.activeSessionsCount,
                      defaultValue: `${summary.activeSessionsCount} sessões ativas`,
                    })}
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:block">
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px]",
                  lifecycle === "STABLE"
                    ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                    : lifecycle === "DEPRECATED"
                      ? "border-rose-500/30 text-rose-500"
                      : "border-amber-500/30 text-amber-600",
                )}
              >
                {lifecycleLabel(lifecycle)}
              </Badge>
              <Badge
                variant="outline"
                className="ml-1.5 text-[10px] sm:ml-0 sm:mt-1"
              >
                {kindLabel(summary.definition.kind)}
              </Badge>
            </div>
            <div className="min-w-0">
              <Select
                value={configuredMode}
                disabled={saving || summary.definition.isSystemCritical}
                data-testid={`module-availability-${key}`}
                aria-label={`${t("settings:modules.availabilityMode", "Disponibilidade")}: ${summary.definition.name}`}
                onChange={(event) =>
                  onAvailabilityChange(
                    summary,
                    event.target.value as AvailabilityMode,
                  )
                }
                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {AVAILABILITY_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {modeLabel(mode)}
                  </option>
                ))}
              </Select>
              {effectiveDiffers && (
                <p className="mt-1 truncate text-[10px] text-amber-600 dark:text-amber-400">
                  {t("settings:modules.effective", "Efetivo")}:{" "}
                  {summary.effectiveDecision.blockedByKey
                    ? `${t("settings:modules.blockedBy", "Bloqueado por")} ${summary.effectiveDecision.blockedByKey}`
                    : modeLabel(summary.effectiveDecision.availabilityMode)}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid={`module-details-${key}`}
              onClick={() => onOpenDetails(summary)}
              className="h-8 gap-1.5 text-xs sm:justify-self-end"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {t("settings:modules.configure", "Configurar")}
            </Button>
          </div>
        </div>
      );
      return hasChildren && expanded
        ? [row, ...renderNodes(key, depth + 1)]
        : [row];
    });
  };

  return (
    <div className="space-y-4" data-testid={`module-domain-tab-${domainId}`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            {domainTitle}
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            {domainDescription}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
          <Badge variant="outline">
            {modules.length}{" "}
            {t("settings:modules.overview.records", "registros")}
          </Badge>
          <Badge variant="outline">
            {modules.filter((item) => item.effectiveDecision.allowed).length}{" "}
            {t("settings:modules.overview.effective", "efetivos")}
          </Badge>
          <Badge variant="outline">
            {modules.reduce((sum, item) => sum + item.activeSessionsCount, 0)}{" "}
            {t("settings:modules.overview.sessions", "sessões")}
          </Badge>
        </div>
      </div>

      <Card
        className="space-y-3 border-border bg-card p-3"
        data-testid="module-domain-toolbar"
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]">
          <div className="relative min-w-0">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={filters.search ?? ""}
              onChange={(event) => setFilter("search", event.target.value)}
              placeholder={t(
                "settings:modules.searchPlaceholder",
                "Buscar módulo ou funcionalidade...",
              )}
              className="h-8 pl-8 text-xs"
              data-testid="module-search-input"
            />
          </div>
          <FilterSelect
            testId="module-filter-lifecycle"
            value={filters.lifecycle ?? "ALL"}
            label={t("settings:modules.lifecycle", "Maturidade")}
            onChange={(value) =>
              setFilter("lifecycle", value as LifecycleStatus | "ALL")
            }
            options={LIFECYCLE_STATUSES.map((status) => [
              status,
              lifecycleLabel(status),
            ])}
          />
          <FilterSelect
            testId="module-filter-availability"
            value={filters.availability ?? "ALL"}
            label={t("settings:modules.availabilityMode", "Disponibilidade")}
            onChange={(value) =>
              setFilter("availability", value as AvailabilityMode | "ALL")
            }
            options={AVAILABILITY_MODES.map((mode) => [mode, modeLabel(mode)])}
          />
          <FilterSelect
            testId="module-filter-kind"
            value={filters.kind ?? "ALL"}
            label={t("settings:modules.kind", "Tipo de recurso")}
            onChange={(value) =>
              setFilter("kind", value as FeatureKind | "ALL")
            }
            options={KIND_OPTIONS.map((kind) => [kind, kindLabel(kind)])}
          />
          <FilterSelect
            testId="module-filter-effective"
            value={filters.effective ?? "ALL"}
            label={t("settings:modules.effectiveState", "Estado efetivo")}
            onChange={(value) =>
              setFilter("effective", value as ModuleDomainFilters["effective"])
            }
            options={[
              ["ENABLED", modeLabel("ENABLED")],
              ["BLOCKED", t("settings:modules.blocked", "Bloqueado")],
              ["DIFFERENT", t("settings:modules.different", "Diferente")],
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/60 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-[11px]"
            onClick={expandAll}
            data-testid="module-expand-all"
          >
            {t("settings:modules.expandAll", "Expandir todos")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-[11px]"
            onClick={collapseAll}
            data-testid="module-collapse-all"
          >
            {t("settings:modules.collapseAll", "Recolher todos")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            onClick={clearFilters}
            disabled={!isFiltering}
            data-testid="module-clear-filters"
          >
            {t("settings:modules.clearFilters", "Limpar filtros")}
          </Button>
        </div>
      </Card>

      <div className="overflow-hidden rounded-xl border border-border bg-card/40">
        {result.visibleModules.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {t(
              "settings:modules.filteredEmpty",
              "Nenhum módulo corresponde aos filtros selecionados.",
            )}
          </div>
        ) : (
          <div>{renderNodes(null)}</div>
        )}
      </div>
    </div>
  );
}

function FilterSelect({
  testId,
  value,
  label,
  options,
  onChange,
}: {
  testId: string;
  value: string;
  label: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <Select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      data-testid={testId}
      className="h-8 min-w-0 rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <option value="ALL">{t("settings:modules.all", "Todos")}</option>
      {options.map(([option, optionLabel]) => (
        <option key={option} value={option}>
          {optionLabel}
        </option>
      ))}
    </Select>
  );
}
