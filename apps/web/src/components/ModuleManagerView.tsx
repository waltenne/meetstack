import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  Sliders,
  Wrench,
  X,
} from "lucide-react";
import { Badge, Button, Card, Input, cn } from "@meetstack/ui";
import type {
  AdminFeatureSummary,
  AvailabilityMode,
  DisablePolicy,
  FeatureAuditEvent,
  FeatureImpact,
  LifecycleStatus,
  PresentationModuleSettings,
  PresentationSourceDescriptor,
} from "@meetstack/contracts";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { useUserPreferences } from "../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../lib/regional-format.js";

const ADMIN_HEADERS = {
  "Content-Type": "application/json",
  "x-workspace-id": "default",
  "x-user-id": "admin",
  "x-user-role": "admin",
  authorization: `Bearer ${process.env.MEETSTACK_ADMIN_TOKEN || ""}`,
};

const AVAILABILITY_MODES: AvailabilityMode[] = [
  "ENABLED",
  "INTERNAL",
  "MAINTENANCE",
  "DISABLED",
];

const LIFECYCLE_STATUSES: LifecycleStatus[] = [
  "PLANNED",
  "DEVELOPMENT",
  "ALPHA",
  "BETA",
  "STABLE",
  "DEPRECATED",
];

type LoadError = {
  status: number | null;
  requestId: string | null;
};

function lifecycleBadgeClass(status: LifecycleStatus) {
  switch (status) {
    case "STABLE":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    case "BETA":
      return "bg-indigo-500/10 text-indigo-500 border-indigo-500/20";
    case "ALPHA":
    case "DEVELOPMENT":
      return "bg-amber-500/10 text-amber-500 border-amber-500/20";
    case "DEPRECATED":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
    default:
      return "bg-muted/70 text-muted-foreground border-border";
  }
}

export function ModuleManagerView() {
  const { t } = useTranslation(["settings", "common"]);
  const { refreshCapabilities } = useCapabilities();
  const { preferences } = useUserPreferences();

  const [modules, setModules] = useState<AdminFeatureSummary[]>([]);
  const [environment, setEnvironment] = useState("development");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"ALL" | AvailabilityMode>("ALL");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>(
    () => {
      try {
        const stored = localStorage.getItem("meetstack_module_tree_expanded");
        if (stored) return JSON.parse(stored) as Record<string, boolean>;
      } catch {
        // Use the useful default expansion when local storage is unavailable.
      }
      return {
        live_engagement: true,
        interactions: true,
        quiz: true,
        settings: true,
      };
    },
  );

  const updateExpandedKeys = useCallback(
    (
      updater: (current: Record<string, boolean>) => Record<string, boolean>,
    ) => {
      setExpandedKeys((current) => {
        const next = updater(current);
        try {
          localStorage.setItem(
            "meetstack_module_tree_expanded",
            JSON.stringify(next),
          );
        } catch {
          // Expansion persistence is a non-critical local preference.
        }
        return next;
      });
    },
    [],
  );

  // Detail Drawer State
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<
    | "overview"
    | "availability"
    | "settings"
    | "dependencies"
    | "workspaces"
    | "history"
  >("overview");
  const [impact, setImpact] = useState<FeatureImpact | null>(null);
  const [history, setHistory] = useState<FeatureAuditEvent[]>([]);
  const [draftMode, setDraftMode] = useState<AvailabilityMode>("ENABLED");
  const [draftLifecycle, setDraftLifecycle] =
    useState<LifecycleStatus>("STABLE");
  const [draftMaintenanceMsg, setDraftMaintenanceMsg] = useState("");
  const [draftDisablePolicy, setDraftDisablePolicy] =
    useState<DisablePolicy>("graceful");
  const [draftTesters, setDraftTesters] = useState("");
  const [draftReason, setDraftReason] = useState("");
  const [moduleSettings, setModuleSettings] =
    useState<PresentationModuleSettings | null>(null);
  const [savedModuleSettings, setSavedModuleSettings] =
    useState<PresentationModuleSettings | null>(null);
  const [moduleSettingsVersion, setModuleSettingsVersion] = useState(1);
  const [sourceCatalog, setSourceCatalog] = useState<
    PresentationSourceDescriptor[]
  >([]);
  const [moduleSettingsReason, setModuleSettingsReason] = useState("");

  // Workspace Override State
  const [wsIdInput, setWsIdInput] = useState("acme");
  const [wsModeInput, setWsModeInput] = useState<AvailabilityMode>("ENABLED");
  const [wsReasonInput, setWsReasonInput] = useState("");

  // Kill switch reason
  const [killReason, setKillReason] = useState("");

  const fetchModules = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/modules", { headers: ADMIN_HEADERS });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          requestId?: string;
        };
        setLoadError({
          status: res.status,
          requestId: body.requestId ?? res.headers.get("x-request-id"),
        });
        return;
      }
      const data = (await res.json()) as {
        environment: string;
        modules: AdminFeatureSummary[];
      };
      setModules(data.modules);
      setEnvironment(data.environment);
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

  const selectedSummary = useMemo(
    () => modules.find((m) => m.definition.key === selectedKey) ?? null,
    [modules, selectedKey],
  );

  const loadDetails = useCallback(async (featureKey: string) => {
    try {
      const [impactRes, historyRes] = await Promise.all([
        fetch(`/api/admin/features/${featureKey}/impact`, {
          headers: ADMIN_HEADERS,
        }),
        fetch(`/api/admin/features/${featureKey}/history`, {
          headers: ADMIN_HEADERS,
        }),
      ]);
      if (impactRes.ok) {
        setImpact((await impactRes.json()) as FeatureImpact);
      }
      if (historyRes.ok) {
        const h = (await historyRes.json()) as { events: FeatureAuditEvent[] };
        setHistory(h.events);
      }
    } catch {
      // Non-fatal detail fetch failure
    }
  }, []);

  const openDetails = (summary: AdminFeatureSummary) => {
    setSelectedKey(summary.definition.key);
    setDetailTab("overview");
    setDraftMode(summary.configuration.availabilityMode);
    setDraftLifecycle(
      summary.configuration.lifecycleStatus ??
        summary.definition.lifecycleStatus,
    );
    setDraftMaintenanceMsg(summary.configuration.maintenanceMessage ?? "");
    setDraftDisablePolicy(summary.configuration.disablePolicy);
    setDraftTesters(summary.configuration.internalTesters.join(", "));
    setDraftReason("");
    setKillReason("");
    void loadDetails(summary.definition.key);
    if (summary.definition.key === "presentations") {
      void fetch("/api/admin/modules/presentations/settings", {
        headers: ADMIN_HEADERS,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json() as Promise<{
            global: { settings: PresentationModuleSettings; version: number };
            catalog: PresentationSourceDescriptor[];
          }>;
        })
        .then((value) => {
          setModuleSettings(structuredClone(value.global.settings));
          setSavedModuleSettings(structuredClone(value.global.settings));
          setModuleSettingsVersion(value.global.version);
          setSourceCatalog(value.catalog);
        })
        .catch(() =>
          setError(
            t(
              "settings:modules.sourceSettingsLoadError",
              "Não foi possível carregar as fontes de apresentação.",
            ),
          ),
        );
    } else {
      setModuleSettings(null);
      setSavedModuleSettings(null);
      setSourceCatalog([]);
    }
  };

  const moduleSettingsDirty =
    JSON.stringify(moduleSettings) !== JSON.stringify(savedModuleSettings);
  const saveModuleSettings = async () => {
    if (
      !moduleSettings ||
      !moduleSettingsDirty ||
      moduleSettingsReason.trim().length < 3
    )
      return;
    try {
      setSaving(true);
      const response = await fetch(
        "/api/admin/modules/presentations/settings",
        {
          method: "PUT",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            settings: moduleSettings,
            reason: moduleSettingsReason.trim(),
            expectedVersion: moduleSettingsVersion,
          }),
        },
      );
      const body = (await response.json()) as {
        result?: { settings: PresentationModuleSettings; version: number };
        message?: string;
      };
      if (!response.ok || !body.result)
        throw new Error(body.message ?? `HTTP ${response.status}`);
      setModuleSettings(structuredClone(body.result.settings));
      setSavedModuleSettings(structuredClone(body.result.settings));
      setModuleSettingsVersion(body.result.version);
      setModuleSettingsReason("");
      setFeedback(
        t(
          "settings:modules.sourceSettingsSaved",
          "Fontes de apresentação atualizadas.",
        ),
      );
      await loadDetails("presentations");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickModeChange = async (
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
    try {
      setSaving(true);
      setError(null);
      const res = await fetch(
        `/api/admin/features/${summary.definition.key}/configuration`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: nextMode,
            disablePolicy:
              summary.activeSessionsCount > 0 ? "graceful" : "immediate",
            reason: `Quick availability change to ${nextMode}`,
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setFeedback(
        `${summary.definition.name}: ${t(`settings:modules.modes.${nextMode}`, nextMode)}`,
      );
      await Promise.all([fetchModules(), refreshCapabilities()]);
      if (selectedKey === summary.definition.key) {
        await loadDetails(summary.definition.key);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDetails = async () => {
    if (!selectedSummary) return;
    try {
      setSaving(true);
      setError(null);
      const testers = draftTesters
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(
        `/api/admin/features/${selectedSummary.definition.key}/configuration`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: draftMode,
            lifecycleStatus: draftLifecycle,
            maintenanceMessage:
              draftMode === "MAINTENANCE"
                ? draftMaintenanceMsg.trim() || null
                : null,
            disablePolicy: draftDisablePolicy,
            internalTesters: testers,
            reason: draftReason.trim() || null,
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setFeedback(
        t("settings:modules.saved", "Configuração do módulo atualizada."),
      );
      await Promise.all([
        fetchModules(),
        refreshCapabilities(),
        loadDetails(selectedSummary.definition.key),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkspaceOverride = async () => {
    if (!selectedSummary || !wsIdInput.trim()) return;
    try {
      setSaving(true);
      setError(null);
      const res = await fetch(
        `/api/admin/workspaces/${encodeURIComponent(wsIdInput.trim())}/features/${selectedSummary.definition.key}`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: wsModeInput,
            reason: wsReasonInput.trim() || "Workspace override via UI",
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setFeedback(
        `Override salvo para workspace '${wsIdInput.trim()}' (${wsModeInput})`,
      );
      setWsReasonInput("");
      await Promise.all([
        fetchModules(),
        refreshCapabilities(),
        loadDetails(selectedSummary.definition.key),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Workspace override failed",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveWorkspaceOverride = async (workspaceId: string) => {
    if (!selectedSummary) return;
    try {
      setSaving(true);
      await fetch(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/features/${selectedSummary.definition.key}`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({ availabilityMode: null }),
        },
      );
      await Promise.all([
        fetchModules(),
        refreshCapabilities(),
        loadDetails(selectedSummary.definition.key),
      ]);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleKillSwitch = async () => {
    if (!selectedSummary) return;
    const nextActive = !selectedSummary.configuration.killSwitchActive;
    const reason =
      killReason.trim() ||
      (nextActive
        ? "Emergency kill switch activated by administrator"
        : "Emergency kill switch cleared by administrator");
    try {
      setSaving(true);
      setError(null);
      const res = await fetch(
        `/api/admin/features/${selectedSummary.definition.key}/kill-switch`,
        {
          method: "POST",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            active: nextActive,
            disablePolicy: "immediate",
            reason,
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setKillReason("");
      await Promise.all([
        fetchModules(),
        refreshCapabilities(),
        loadDetails(selectedSummary.definition.key),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kill switch failed");
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (auditEventId?: string) => {
    if (!selectedSummary) return;
    try {
      setSaving(true);
      setError(null);
      const res = await fetch(
        `/api/admin/features/${selectedSummary.definition.key}/rollback`,
        {
          method: "POST",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            auditEventId,
            reason: "Rollback triggered from Module Manager UI",
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setFeedback(
        t("settings:modules.rollbackDone", "Alteração revertida com sucesso."),
      );
      await Promise.all([
        fetchModules(),
        refreshCapabilities(),
        loadDetails(selectedSummary.definition.key),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rollback failed");
    } finally {
      setSaving(false);
    }
  };

  const metrics = useMemo(() => {
    const counts = {
      total: modules.length,
      ENABLED: 0,
      INTERNAL: 0,
      MAINTENANCE: 0,
      DISABLED: 0,
    };
    for (const m of modules) {
      counts[m.configuration.availabilityMode] += 1;
    }
    return counts;
  }, [modules]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = modules.filter((m) => {
      const matchesMode =
        modeFilter === "ALL" || m.configuration.availabilityMode === modeFilter;
      if (!matchesMode) return false;
      if (!q) return true;
      return (
        m.definition.name.toLowerCase().includes(q) ||
        m.definition.key.toLowerCase().includes(q) ||
        m.definition.description.toLowerCase().includes(q)
      );
    });
    if (!q && modeFilter === "ALL") return modules;

    const byKey = new Map(modules.map((item) => [item.definition.key, item]));
    const visibleKeys = new Set(matches.map((item) => item.definition.key));
    for (const match of matches) {
      let parentKey = match.definition.parentKey;
      while (parentKey) {
        visibleKeys.add(parentKey);
        parentKey = byKey.get(parentKey)?.definition.parentKey ?? null;
      }
    }
    return modules.filter((item) => visibleKeys.has(item.definition.key));
  }, [modules, searchQuery, modeFilter]);

  const isFiltering = searchQuery.trim().length > 0 || modeFilter !== "ALL";

  const loadErrorCopy = loadError
    ? loadError.status === 401
      ? {
          title: t("settings:modules.errors.unauthorizedTitle"),
          description: t("settings:modules.errors.unauthorizedDescription"),
        }
      : loadError.status === 403
        ? {
            title: t("settings:modules.errors.forbiddenTitle"),
            description: t("settings:modules.errors.forbiddenDescription"),
          }
        : {
            title: t("settings:modules.errors.unavailableTitle"),
            description: t("settings:modules.errors.unavailableDescription"),
          }
    : null;

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, AdminFeatureSummary[]>();
    for (const item of filteredModules) {
      const parent = item.definition.parentKey ?? null;
      const list = map.get(parent) ?? [];
      list.push(item);
      map.set(parent, list);
    }
    return map;
  }, [filteredModules]);

  const renderTreeRows = (
    parentKey: string | null,
    depth = 0,
  ): React.ReactNode[] => {
    const items = childrenByParent.get(parentKey) ?? [];
    const rows: React.ReactNode[] = [];

    for (const item of items) {
      const key = item.definition.key;
      const hasChildren = (childrenByParent.get(key)?.length ?? 0) > 0;
      const isExpanded = Boolean(expandedKeys[key]);
      const mode = item.configuration.availabilityMode;
      const lifecycle =
        item.configuration.lifecycleStatus ?? item.definition.lifecycleStatus;
      const effectiveDiffers =
        item.effectiveDecision.availabilityMode !== mode ||
        (mode === "ENABLED" && !item.effectiveDecision.allowed);

      rows.push(
        <div
          key={key}
          data-testid={`module-row-${key}`}
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_2.5rem] md:grid-cols-[minmax(0,1fr)_10rem_13rem_2.5rem] md:items-center gap-2 px-3 py-2.5 min-h-12 border-b border-border/60 hover:bg-muted/30 transition-colors",
            selectedKey === key && "bg-primary/5",
          )}
        >
          <div
            className="col-span-2 md:col-span-1 flex items-center gap-2 min-w-0"
            style={{ paddingLeft: `${depth * 20}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={() =>
                  updateExpandedKeys((previous) => ({
                    ...previous,
                    [key]: !previous[key],
                  }))
                }
                className="p-0.5 rounded hover:bg-accent text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={
                  isExpanded
                    ? `${t("common:collapse", "Recolher")} ${item.definition.name}`
                    : `${t("common:expand", "Expandir")} ${item.definition.name}`
                }
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm font-semibold text-foreground">
                  {item.definition.name}
                </span>
                {item.definition.isSystemCritical && (
                  <Badge
                    variant="outline"
                    className="text-[10px] py-0 px-1.5 bg-primary/10 text-primary border-primary/20 gap-1"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>{t("settings:modules.critical", "Crítico")}</span>
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className={cn(
                    "md:hidden text-[10px] py-0 px-1.5",
                    lifecycleBadgeClass(lifecycle),
                  )}
                >
                  {t(
                    `settings:modules.lifecycleStatuses.${lifecycle}`,
                    lifecycle,
                  )}
                </Badge>
                {item.activeSessionsCount > 0 && (
                  <Badge
                    variant="outline"
                    className="text-[10px] py-0 px-1.5 bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                  >
                    {t("settings:modules.activeSessions", {
                      count: item.activeSessionsCount,
                      defaultValue: `${item.activeSessionsCount} sessões ativas`,
                    })}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn(
              "hidden md:inline-flex w-fit text-[10px] py-0 px-1.5",
              lifecycleBadgeClass(lifecycle),
            )}
          >
            {t(`settings:modules.lifecycleStatuses.${lifecycle}`, lifecycle)}
          </Badge>

          <div className="min-w-0">
            {item.definition.isSystemCritical ? (
              <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="h-3.5 w-3.5" />
                {t("settings:modules.protected", "Protegido")}
              </div>
            ) : (
              <select
                value={mode}
                disabled={saving}
                data-testid={`module-availability-${key}`}
                aria-label={`${t("settings:modules.availabilityMode", "Disponibilidade")}: ${item.definition.name}`}
                onChange={(event) =>
                  void handleQuickModeChange(
                    item,
                    event.target.value as AvailabilityMode,
                  )
                }
                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {AVAILABILITY_MODES.map((availabilityMode) => (
                  <option key={availabilityMode} value={availabilityMode}>
                    {t(
                      `settings:modules.modes.${availabilityMode}`,
                      availabilityMode,
                    )}
                  </option>
                ))}
              </select>
            )}
            {effectiveDiffers && (
              <p className="mt-1 truncate text-[10px] text-amber-600 dark:text-amber-400">
                {t("settings:modules.effective", "Efetivo")}:{" "}
                {item.effectiveDecision.blockedByKey
                  ? `${t("settings:modules.blockedBy", "Bloqueado por")} ${item.effectiveDecision.blockedByKey}`
                  : t(
                      `settings:modules.modes.${item.effectiveDecision.availabilityMode}`,
                      item.effectiveDecision.availabilityMode,
                    )}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              data-testid={`module-details-${key}`}
              onClick={() => openDetails(item)}
              className="h-8 w-8 p-0"
              aria-label={`${t("settings:modules.details", "Detalhes")}: ${item.definition.name}`}
            >
              <Sliders className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>,
      );

      if (hasChildren && (isExpanded || isFiltering)) {
        rows.push(...renderTreeRows(key, depth + 1));
      }
    }

    return rows;
  };

  return (
    <div className="space-y-6" data-testid="module-manager-view">
      {/* Operational context; page title is owned by SettingsView. */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="max-w-2xl text-xs text-muted-foreground">
          {t(
            "settings:modules.subtitle",
            "Controle disponibilidade em tempo real, estágios de maturidade, overrides por workspace e auditoria.",
          )}
        </p>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="text-xs bg-muted/40 border-border"
          >
            {t("settings:modules.environment", "Ambiente")}:{" "}
            {t(`settings:modules.environments.${environment}`, environment)}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchModules()}
            disabled={loading}
            className="h-8 text-xs gap-1.5"
          >
            <RefreshCw
              className={cn("w-3.5 h-3.5", loading && "animate-spin")}
            />
            <span>{t("settings:infra.refresh", "Atualizar")}</span>
          </Button>
        </div>
      </div>

      {/* Feedback / Error banners */}
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 text-xs flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search, real counters and tree controls */}
      {!loadError && (
        <div className="space-y-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                "settings:modules.searchPlaceholder",
                "Buscar módulo ou funcionalidade...",
              )}
              className="pl-8 h-9 text-xs"
              data-testid="module-search-input"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", ...AVAILABILITY_MODES] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setModeFilter(filter)}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                  modeFilter === filter
                    ? "bg-primary/10 border-primary text-primary"
                    : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/40",
                )}
              >
                {filter === "ALL"
                  ? t("settings:modules.all", "Todos")
                  : t(`settings:modules.modes.${filter}`, filter)}{" "}
                {!loading && (
                  <span className="tabular-nums text-[10px] opacity-75">
                    ({filter === "ALL" ? metrics.total : metrics[filter]})
                  </span>
                )}
              </button>
            ))}
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" />
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={() =>
                updateExpandedKeys(() =>
                  Object.fromEntries(
                    modules.map((item) => [item.definition.key, true]),
                  ),
                )
              }
            >
              {t("settings:modules.expandAll", "Expandir todos")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={() => updateExpandedKeys(() => ({}))}
            >
              {t("settings:modules.collapseAll", "Recolher todos")}
            </Button>
          </div>
        </div>
      )}

      {/* Hierarchical Module Tree */}
      <Card
        className="border border-border bg-card overflow-hidden"
        data-density-surface
      >
        <div className="hidden md:grid grid-cols-[minmax(0,1fr)_10rem_13rem_2.5rem] gap-2 border-b border-border bg-muted/35 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{t("settings:modules.moduleColumn", "Módulo")}</span>
          <span>{t("settings:modules.lifecycle", "Maturidade")}</span>
          <span>
            {t("settings:modules.availabilityMode", "Disponibilidade")}
          </span>
          <span className="sr-only">{t("common:actions", "Ações")}</span>
        </div>
        {loading && modules.length === 0 ? (
          <div className="space-y-3 p-4" role="status" aria-live="polite">
            <span className="sr-only">{t("settings:modules.loading")}</span>
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-12 animate-pulse rounded-md bg-muted/60"
              />
            ))}
          </div>
        ) : loadError && loadErrorCopy ? (
          <div
            className="flex flex-col items-center gap-3 p-8 text-center"
            role="alert"
            data-testid={`module-manager-error-${loadError.status ?? "network"}`}
          >
            <ShieldAlert className="h-8 w-8 text-amber-500" />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {loadErrorCopy.title}
              </h3>
              <p className="mt-1 max-w-lg text-xs text-muted-foreground">
                {loadErrorCopy.description}
              </p>
              {loadError.requestId && (
                <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                  {t("settings:modules.errors.requestId")}:{" "}
                  {loadError.requestId}
                </p>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchModules()}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                {t("settings:modules.errors.retry")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => window.history.back()}
              >
                {t("settings:modules.errors.back")}
              </Button>
            </div>
          </div>
        ) : filteredModules.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {modules.length === 0
              ? t("settings:modules.empty")
              : t("settings:modules.filteredEmpty")}
          </div>
        ) : (
          <div>{renderTreeRows(null, 0)}</div>
        )}
      </Card>

      {/* Detail Sheet / Drawer */}
      {selectedSummary && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          data-testid="module-detail-drawer"
        >
          <div className="w-full max-w-xl bg-background border-l border-border h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-border">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-foreground">
                    {selectedSummary.definition.name}
                  </h3>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {selectedSummary.definition.key}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {selectedSummary.definition.description}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedKey(null)}
                aria-label="Fechar detalhes"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div
              role="tablist"
              className="flex gap-1 overflow-x-auto border-b border-border pb-2"
            >
              {(
                [
                  [
                    "overview",
                    t("settings:modules.tabs.overview", "Visão geral"),
                  ],
                  [
                    "availability",
                    t("settings:modules.tabs.availability", "Disponibilidade"),
                  ],
                  ...(selectedSummary.definition.key === "presentations"
                    ? ([
                        [
                          "settings",
                          t("settings:modules.tabs.settings", "Configurações"),
                        ],
                      ] as const)
                    : []),
                  [
                    "dependencies",
                    t("settings:modules.tabs.dependencies", "Dependências"),
                  ],
                  [
                    "workspaces",
                    t("settings:modules.tabs.workspaces", "Workspaces"),
                  ],
                  ["history", t("settings:modules.tabs.history", "Histórico")],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === tab}
                  data-testid={`module-detail-tab-${tab}`}
                  onClick={() => setDetailTab(tab)}
                  className={cn(
                    "whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium",
                    detailTab === tab
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {detailTab === "overview" && (
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-3 rounded-xl border border-border bg-muted/20 p-4 text-xs">
                <dt className="text-muted-foreground">Feature key</dt>
                <dd className="font-mono">{selectedSummary.definition.key}</dd>
                <dt className="text-muted-foreground">Categoria</dt>
                <dd>{selectedSummary.definition.category}</dd>
                <dt className="text-muted-foreground">Versão</dt>
                <dd>{selectedSummary.definition.version}</dd>
                <dt className="text-muted-foreground">Estado efetivo</dt>
                <dd>
                  {t(
                    `settings:modules.modes.${selectedSummary.effectiveDecision.availabilityMode}`,
                    selectedSummary.effectiveDecision.availabilityMode,
                  )}
                </dd>
              </dl>
            )}

            {detailTab === "settings" && moduleSettings && (
              <div
                className="space-y-4"
                data-testid="presentation-source-settings"
              >
                <div>
                  <h4 className="text-sm font-semibold">
                    {t(
                      "settings:modules.presentationSources.title",
                      "Fontes de apresentação",
                    )}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(
                      "settings:modules.presentationSources.description",
                      "Gerencie os formatos de arquivos, fontes externas e métodos de criação disponíveis neste módulo.",
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <Badge variant="outline">
                    {
                      Object.values(moduleSettings.sources).filter(
                        (source) => source.enabled,
                      ).length
                    }{" "}
                    / {sourceCatalog.length}{" "}
                    {t(
                      "settings:modules.presentationSources.enabled",
                      "habilitadas",
                    )}
                  </Badge>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setModuleSettings({
                          ...moduleSettings,
                          sources: Object.fromEntries(
                            Object.keys(moduleSettings.sources).map((id) => [
                              id,
                              { enabled: true },
                            ]),
                          ) as PresentationModuleSettings["sources"],
                        })
                      }
                    >
                      {t(
                        "settings:modules.presentationSources.enableAll",
                        "Habilitar todas",
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setModuleSettings({
                          ...moduleSettings,
                          sources: Object.fromEntries(
                            Object.keys(moduleSettings.sources).map((id) => [
                              id,
                              { enabled: false },
                            ]),
                          ) as PresentationModuleSettings["sources"],
                        })
                      }
                    >
                      {t(
                        "settings:modules.presentationSources.disableAll",
                        "Desabilitar todas",
                      )}
                    </Button>
                  </div>
                </div>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {sourceCatalog.map((source) => (
                    <label
                      key={source.id}
                      className="flex cursor-pointer items-start justify-between gap-3 p-3"
                    >
                      <span>
                        <span className="text-xs font-semibold">
                          {source.id.replaceAll("_", " ")}
                        </span>
                        <span className="ml-2 text-[10px] text-muted-foreground">
                          {source.extensions.join(", ")}
                        </span>
                        <span className="block text-[10px] text-muted-foreground">
                          {source.compatibility} ·{" "}
                          {source.capabilities.join(" · ")}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-label={source.id}
                        checked={moduleSettings.sources[source.id].enabled}
                        onChange={(event) =>
                          setModuleSettings({
                            ...moduleSettings,
                            sources: {
                              ...moduleSettings.sources,
                              [source.id]: { enabled: event.target.checked },
                            },
                          })
                        }
                        className="h-4 w-4 accent-primary"
                      />
                    </label>
                  ))}
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold">
                    {t(
                      "settings:modules.presentationSources.existingPolicy",
                      "Política para apresentações existentes",
                    )}
                  </span>
                  <select
                    value={moduleSettings.existingPresentationPolicy}
                    onChange={(event) =>
                      setModuleSettings({
                        ...moduleSettings,
                        existingPresentationPolicy: event.target
                          .value as PresentationModuleSettings["existingPresentationPolicy"],
                      })
                    }
                    className="h-9 w-full rounded-md border border-border bg-background px-2"
                  >
                    <option value="preserve_existing">
                      {t(
                        "settings:modules.presentationSources.preserve",
                        "Preservar apresentações existentes",
                      )}
                    </option>
                    <option value="block_execution">
                      {t(
                        "settings:modules.presentationSources.block",
                        "Bloquear novas execuções",
                      )}
                    </option>
                  </select>
                </label>
                <Input
                  value={moduleSettingsReason}
                  onChange={(event) =>
                    setModuleSettingsReason(event.target.value)
                  }
                  placeholder={t(
                    "settings:modules.presentationSources.reason",
                    "Motivo da alteração (obrigatório)",
                  )}
                />
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      savedModuleSettings &&
                      setModuleSettings(structuredClone(savedModuleSettings))
                    }
                    disabled={!moduleSettingsDirty}
                  >
                    {t("common:cancel", "Cancelar")}
                  </Button>
                  <Button
                    onClick={() => void saveModuleSettings()}
                    disabled={
                      saving ||
                      !moduleSettingsDirty ||
                      moduleSettingsReason.trim().length < 3
                    }
                  >
                    {t("settings:modules.saveChanges", "Salvar alterações")}
                  </Button>
                </div>
                {moduleSettingsDirty && (
                  <p role="status" className="text-xs text-amber-600">
                    {t(
                      "settings:modules.presentationSources.pending",
                      "Alterações pendentes",
                    )}
                  </p>
                )}
              </div>
            )}

            {/* Availability & Lifecycle Controls */}
            {detailTab === "availability" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-foreground">
                    {t(
                      "settings:modules.availabilityMode",
                      "Modo de disponibilidade",
                    )}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {AVAILABILITY_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={
                          selectedSummary.definition.isSystemCritical &&
                          (m === "DISABLED" || m === "MAINTENANCE")
                        }
                        data-testid={`detail-mode-${m}`}
                        onClick={() => setDraftMode(m)}
                        className={cn(
                          "px-3 py-2 rounded-lg border text-xs font-medium transition-colors disabled:opacity-40",
                          draftMode === m
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {t(`settings:modules.modes.${m}`, m)}
                      </button>
                    ))}
                  </div>
                </div>

                {draftMode === "MAINTENANCE" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      {t(
                        "settings:modules.maintenanceMessage",
                        "Mensagem de manutenção",
                      )}
                    </label>
                    <Input
                      value={draftMaintenanceMsg}
                      onChange={(e) => setDraftMaintenanceMsg(e.target.value)}
                      placeholder="Ex: Voltamos em 15 minutos após manutenção programada."
                      className="h-9 text-xs"
                      data-testid="detail-maintenance-message"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      {t("settings:modules.lifecycle", "Estágio de maturidade")}
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {LIFECYCLE_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setDraftLifecycle(st)}
                          className={cn(
                            "px-2 py-1 rounded text-[10px] font-medium border",
                            draftLifecycle === st
                              ? "bg-primary/15 border-primary text-primary"
                              : "border-border text-muted-foreground",
                          )}
                        >
                          {t(`settings:modules.lifecycleStatuses.${st}`, st)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      {t(
                        "settings:modules.disablePolicy",
                        "Política de desativação",
                      )}
                    </label>
                    <div className="flex gap-2">
                      {(["graceful", "immediate"] as const).map((policy) => (
                        <button
                          key={policy}
                          type="button"
                          data-testid={`detail-disable-policy-${policy}`}
                          onClick={() => setDraftDisablePolicy(policy)}
                          className={cn(
                            "flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-medium",
                            draftDisablePolicy === policy
                              ? "bg-primary/15 border-primary text-primary"
                              : "border-border text-muted-foreground",
                          )}
                        >
                          {policy === "graceful"
                            ? "Graceful (preservar ativas)"
                            : "Imediata"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {t(
                      "settings:modules.internalTesters",
                      "Testadores internos (IDs separados por vírgula)",
                    )}
                  </label>
                  <Input
                    value={draftTesters}
                    onChange={(e) => setDraftTesters(e.target.value)}
                    placeholder="qa-user-1, tech-lead"
                    className="h-9 text-xs font-mono"
                    data-testid="detail-internal-testers"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {t(
                      "settings:modules.reason",
                      "Motivo da alteração (auditoria)",
                    )}
                  </label>
                  <Input
                    value={draftReason}
                    onChange={(e) => setDraftReason(e.target.value)}
                    placeholder="Ex: Liberação controlada para equipe interna"
                    className="h-9 text-xs"
                    data-testid="detail-reason-input"
                  />
                </div>

                <Button
                  onClick={handleSaveDetails}
                  disabled={saving}
                  data-testid="detail-save-btn"
                  className="w-full"
                >
                  {t("settings:modules.saveChanges", "Salvar alterações")}
                </Button>
              </div>
            )}

            {/* Operational Impact & Dependencies */}
            {detailTab === "dependencies" && impact && (
              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    {t("settings:modules.impactTitle", "Impacto operacional")}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    Risco: {impact.riskLevel}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>Sessões ativas: {impact.activeSessionsCount}</div>
                  <div>Dependentes: {impact.transitiveDependents.length}</div>
                  <div>Rotas: {impact.affectedRoutes.length}</div>
                  <div>Overrides: {impact.workspaceOverridesCount}</div>
                </div>
                {impact.transitiveDependents.length > 0 && (
                  <div className="text-[11px] font-mono text-muted-foreground">
                    Dependentes: {impact.transitiveDependents.join(", ")}
                  </div>
                )}
              </div>
            )}

            {/* Workspace Overrides */}
            {detailTab === "workspaces" && (
              <div className="p-4 rounded-xl border border-border space-y-3">
                <h4 className="text-xs font-semibold flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  {t(
                    "settings:modules.workspaceOverrides",
                    "Overrides por Workspace",
                  )}
                </h4>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    value={wsIdInput}
                    onChange={(e) => setWsIdInput(e.target.value)}
                    placeholder="workspace-id"
                    className="h-8 text-xs font-mono"
                    data-testid="workspace-override-id"
                  />
                  <div className="flex gap-1">
                    {AVAILABILITY_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`workspace-override-mode-${m}`}
                        onClick={() => setWsModeInput(m)}
                        className={cn(
                          "px-2 py-1 rounded text-[10px] border",
                          wsModeInput === m
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border text-muted-foreground",
                        )}
                      >
                        {t(`settings:modules.shortModes.${m}`, m)}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving}
                    onClick={handleSaveWorkspaceOverride}
                    data-testid="workspace-override-save"
                    className="h-8 text-xs shrink-0"
                  >
                    Aplicar
                  </Button>
                </div>
                {selectedSummary.workspaceOverrides.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {selectedSummary.workspaceOverrides.map((ov) => (
                      <div
                        key={ov.scopeId}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-muted/40 border border-border/60"
                      >
                        <span className="font-mono">
                          {ov.scopeId} → {ov.availabilityMode}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveWorkspaceOverride(ov.scopeId)
                          }
                          className="text-rose-500 hover:underline text-[11px]"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Emergency Kill Switch */}
            {detailTab === "availability" &&
              !selectedSummary.definition.isSystemCritical && (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-rose-500 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Kill Switch Emergencial
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[10px] border-rose-500/30 text-rose-500"
                    >
                      {selectedSummary.configuration.killSwitchActive
                        ? "ATIVO"
                        : "INATIVO"}
                    </Badge>
                  </div>
                  <Input
                    value={killReason}
                    onChange={(e) => setKillReason(e.target.value)}
                    placeholder="Motivo emergencial (obrigatório para auditoria)"
                    className="h-8 text-xs"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    data-testid="kill-switch-btn"
                    onClick={handleToggleKillSwitch}
                    className="w-full border-rose-500/40 text-rose-500 hover:bg-rose-500/10"
                  >
                    {selectedSummary.configuration.killSwitchActive
                      ? "Desativar Kill Switch"
                      : "Ativar Kill Switch Imediato"}
                  </Button>
                </div>
              )}

            {/* Audit History & Rollback */}
            {detailTab === "history" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-primary" />
                    {t("settings:modules.auditHistory", "Histórico e Rollback")}
                  </h4>
                  {history.some((h) => h.previousState !== null) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      data-testid="rollback-latest-btn"
                      onClick={() => void handleRollback()}
                      className="h-7 text-xs gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>
                        {t("settings:modules.rollback", "Reverter último")}
                      </span>
                    </Button>
                  )}
                </div>

                {history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhuma alteração registrada ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {history.slice(0, 10).map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-lg border border-border/70 bg-card text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{ev.action}</span>
                          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRegionalDateTime(ev.timestamp, preferences)}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {ev.actorId} ({ev.scopeType}:{ev.scopeId})
                          {ev.reason ? ` — ${ev.reason}` : ""}
                        </div>
                        {ev.previousState && (
                          <button
                            type="button"
                            data-testid={`rollback-btn-${ev.id}`}
                            onClick={() => void handleRollback(ev.id)}
                            className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                          >
                            <Wrench className="w-2.5 h-2.5" />
                            Reverter para estado anterior
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
