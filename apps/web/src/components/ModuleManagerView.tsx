import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  studioFetch,
  Select,
} from "@meetstack/ui";
import type {
  AdminFeatureSummary,
  AvailabilityMode,
} from "@meetstack/contracts";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import {
  MODULE_DOMAIN_IDS,
  MODULE_TAB_IDS,
  classifyFeatureDomain,
  readModuleTabFromUrl,
  readStoredModuleTab,
  storeModuleTab,
  writeModuleTabToUrl,
  type ModuleDomainId,
  type ModuleTabId,
} from "../lib/module-domains.js";
import { ModuleConfigSheet } from "./modules/ModuleConfigSheet.js";
import { ModuleCriticalConfirmDialog } from "./modules/ModuleCriticalConfirmDialog.js";
import { ModuleDomainTab } from "./modules/ModuleDomainTab.js";
import { ModuleOverviewTab } from "./modules/ModuleOverviewTab.js";

type LoadError = { status: number | null; requestId: string | null };
import { ADMIN_HEADERS } from "./settings/panels/shared.js";

export function ModuleManagerView({
  onNavigatePath,
}: {
  onNavigatePath?: (path: string) => void;
} = {}) {
  const { t } = useTranslation(["settings", "common"]);
  const { refreshCapabilities } = useCapabilities();
  const [modules, setModules] = useState<AdminFeatureSummary[]>([]);
  const [environment, setEnvironment] = useState("development");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const managerRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<AdminFeatureSummary | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    summary: AdminFeatureSummary;
    nextMode: AvailabilityMode;
  } | null>(null);

  const initialTab = useMemo(() => {
    if (typeof window === "undefined") return "overview" as ModuleTabId;
    const url = new URL(window.location.href);
    return url.searchParams.has("tab")
      ? readModuleTabFromUrl()
      : readStoredModuleTab();
  }, []);
  const [activeTab, setActiveTab] = useState<ModuleTabId>(initialTab);

  const fetchModules = useCallback(async () => {
    setLoading(true);
    try {
      const response = await studioFetch("/api/admin/modules", {
        headers: ADMIN_HEADERS,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          requestId?: string;
        };
        setLoadError({
          status: response.status,
          requestId: body.requestId ?? response.headers.get("x-request-id"),
        });
        return;
      }
      const data = (await response.json()) as {
        environment: string;
        modules: AdminFeatureSummary[];
      };
      setModules(data.modules ?? []);
      setEnvironment(data.environment ?? "development");
      setLoadError(null);
      setError(null);
    } catch {
      setLoadError({ status: null, requestId: null });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchModules();
  }, [fetchModules]);

  useEffect(() => {
    const handlePopState = () => setActiveTab(readModuleTabFromUrl());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const selectTab = (value: string) => {
    if (!MODULE_TAB_IDS.includes(value as ModuleTabId)) return;
    const next = value as ModuleTabId;
    setActiveTab(next);
    storeModuleTab(next);
    writeModuleTabToUrl(next);
  };

  const domainModules = useMemo(() => {
    const grouped = new Map<ModuleDomainId, AdminFeatureSummary[]>();
    for (const domain of MODULE_DOMAIN_IDS) grouped.set(domain, []);
    for (const summary of modules)
      grouped.get(classifyFeatureDomain(summary.definition))?.push(summary);
    return grouped;
  }, [modules]);

  const refreshAfterMutation = async () => {
    await Promise.all([fetchModules(), refreshCapabilities()]);
  };

  const persistAvailability = async (
    summary: AdminFeatureSummary,
    nextMode: AvailabilityMode,
  ) => {
    setSaving(true);
    setError(null);
    try {
      const response = await studioFetch(
        `/api/admin/features/${summary.definition.key}/configuration`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: nextMode,
            disablePolicy:
              summary.activeSessionsCount > 0 ? "graceful" : "immediate",
            reason: `Availability changed to ${nextMode} from Module Manager`,
          }),
        },
      );
      if (!response.ok)
        throw new Error(
          ((await response.json().catch(() => ({}))) as { error?: string })
            .error ?? `HTTP ${response.status}`,
        );
      await refreshAfterMutation();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setSaving(false);
      setConfirmTarget(null);
    }
  };

  const applyAvailability = async (
    summary: AdminFeatureSummary,
    nextMode: AvailabilityMode,
  ) => {
    if (summary.definition.isSystemCritical && nextMode !== "ENABLED") {
      setError(
        t(
          "settings:modules.criticalProtected",
          "Módulos críticos do sistema não podem ser desativados.",
        ),
      );
      return;
    }
    if (
      nextMode === "DISABLED" ||
      nextMode === "MAINTENANCE" ||
      summary.activeSessionsCount > 0 ||
      modules.some(
        (item) =>
          item.definition.parentKey === summary.definition.key ||
          item.definition.dependencies.includes(summary.definition.key),
      )
    ) {
      setConfirmTarget({ summary, nextMode });
      return;
    }
    await persistAvailability(summary, nextMode);
  };

  const loadErrorCopy =
    loadError?.status === 401
      ? [
          t(
            "settings:modules.errors.unauthorizedTitle",
            "Sessão administrativa necessária",
          ),
          t(
            "settings:modules.errors.unauthorizedDescription",
            "Sua sessão administrativa é inválida ou expirou.",
          ),
        ]
      : loadError?.status === 403
        ? [
            t("settings:modules.errors.forbiddenTitle", "Acesso restrito"),
            t(
              "settings:modules.errors.forbiddenDescription",
              "Você não possui permissão para administrar módulos.",
            ),
          ]
        : [
            t(
              "settings:modules.errors.unavailableTitle",
              "Não foi possível carregar os módulos",
            ),
            t(
              "settings:modules.errors.unavailableDescription",
              "A API está temporariamente indisponível.",
            ),
          ];

  return (
    <div
      ref={managerRef}
      role="region"
      aria-label={t("settings:modules.title")}
      tabIndex={-1}
      className="space-y-3"
      data-testid="module-manager-view"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="max-w-3xl text-xs text-muted-foreground">
            {t(
              "settings:modules.subtitle",
              "Controle disponibilidade em tempo real, estágios de maturidade, overrides por workspace e auditoria.",
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant="outline" className="text-[10px]">
              {t("settings:modules.environment", "Ambiente")}:{" "}
              {t(`settings:modules.environments.${environment}`, environment)}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {modules.length}{" "}
              {t("settings:modules.overview.records", "registros")}
            </Badge>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchModules()}
          disabled={loading}
          className="h-8 gap-1.5 self-start text-xs"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          {t("settings:infra.refresh", "Atualizar")}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
          <div className="h-48 animate-pulse rounded-xl bg-muted/60" />
        </div>
      ) : loadError ? (
        <Card
          className="flex flex-col items-center gap-3 border-border p-8 text-center"
          role="alert"
          data-testid={`module-manager-error-${loadError.status ?? "network"}`}
        >
          <ShieldAlert className="h-8 w-8 text-amber-500" />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {loadErrorCopy[0]}
            </h2>
            <p className="mt-1 max-w-lg text-xs text-muted-foreground">
              {loadErrorCopy[1]}
            </p>
            {loadError.requestId && (
              <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                {t("settings:modules.errors.requestId", "ID da solicitação")}:{" "}
                {loadError.requestId}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchModules()}
          >
            {t("settings:modules.errors.retry", "Tentar novamente")}
          </Button>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={selectTab} className="space-y-3">
          <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-1">
            <TabsTrigger
              value="overview"
              data-testid="module-tab-overview"
              className="shrink-0 text-xs"
            >
              {t("settings:modules.tabs.overview", "Visão geral")}
            </TabsTrigger>
            <TabsTrigger
              value="live-engagement"
              data-testid="module-tab-live-engagement"
              className="shrink-0 text-xs"
            >
              {t(
                "settings:modules.domains.live-engagement.title",
                "Engajamento ao vivo",
              )}
            </TabsTrigger>
            <TabsTrigger
              value="business"
              data-testid="module-tab-business"
              className="shrink-0 text-xs"
            >
              {t("settings:modules.domains.business.title", "Negócios")}
            </TabsTrigger>
            <TabsTrigger
              value="platform"
              data-testid="module-tab-platform"
              className="shrink-0 text-xs"
            >
              {t("settings:modules.domains.platform.title", "Plataforma")}
            </TabsTrigger>
            <TabsTrigger
              value="system-core"
              data-testid="module-tab-system-core"
              className="shrink-0 text-xs"
            >
              {t(
                "settings:modules.domains.system-core.title",
                "Núcleo do sistema",
              )}
            </TabsTrigger>
          </TabsList>
          <Select
            value={activeTab}
            onChange={(event) => selectTab(event.target.value)}
            aria-label={t(
              "settings:modules.mobileTabSelect",
              "Selecionar domínio",
            )}
            className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
          >
            {MODULE_TAB_IDS.map((tab) => (
              <option key={tab} value={tab}>
                {tab === "overview"
                  ? t("settings:modules.tabs.overview", "Visão geral")
                  : t(
                      `settings:modules.domains.${tab}.title`,
                      tab === "live-engagement"
                        ? "Engajamento ao vivo"
                        : tab === "system-core"
                          ? "Núcleo do sistema"
                          : tab === "business"
                            ? "Negócios"
                            : "Plataforma",
                    )}
              </option>
            ))}
          </Select>
          <TabsContent value="overview">
            <ModuleOverviewTab
              modules={modules}
              loading={loading}
              onSelectDomain={(domain) => selectTab(domain)}
            />
          </TabsContent>
          {MODULE_DOMAIN_IDS.map((domain) => (
            <TabsContent key={domain} value={domain}>
              <ModuleDomainTab
                domainId={domain}
                modules={domainModules.get(domain) ?? []}
                saving={saving}
                onOpenDetails={setSelected}
                onAvailabilityChange={(summary, mode) =>
                  void applyAvailability(summary, mode)
                }
              />
            </TabsContent>
          ))}
        </Tabs>
      )}

      <ModuleConfigSheet
        fallbackFocusRef={managerRef}
        open={selected !== null}
        summary={
          selected
            ? (modules.find(
                (item) => item.definition.key === selected.definition.key,
              ) ?? selected)
            : null
        }
        allModules={modules}
        saving={saving}
        onOpenChange={(open) => !open && setSelected(null)}
        onSaved={refreshAfterMutation}
        onNavigatePath={onNavigatePath}
      />
      <ModuleCriticalConfirmDialog
        open={confirmTarget !== null}
        summary={confirmTarget?.summary ?? null}
        nextMode={confirmTarget?.nextMode}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
        onConfirm={() =>
          confirmTarget
            ? persistAvailability(confirmTarget.summary, confirmTarget.nextMode)
            : undefined
        }
      />
    </div>
  );
}
