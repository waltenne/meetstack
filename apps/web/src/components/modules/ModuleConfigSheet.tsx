import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { Badge,
  Button,
  Card,
  Input,
  Sheet,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  studioFetch, Select } from "@meetstack/ui";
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
import {
  AVAILABILITY_MODES,
  LIFECYCLE_STATUSES,
} from "../../lib/module-domains.js";
import { ModuleCriticalConfirmDialog } from "./ModuleCriticalConfirmDialog.js";

import { ADMIN_HEADERS } from "../settings/panels/shared.js";

export function ModuleConfigSheet({
  open,
  summary,
  allModules,
  saving = false,
  onOpenChange,
  onSaved,
  onNavigatePath,
}: {
  open: boolean;
  summary: AdminFeatureSummary | null;
  allModules: AdminFeatureSummary[];
  saving?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void> | void;
  onNavigatePath?: (path: string) => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [tab, setTab] = useState("overview");
  const [mode, setMode] = useState<AvailabilityMode>("ENABLED");
  const [lifecycle, setLifecycle] = useState<LifecycleStatus>("STABLE");
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [disablePolicy, setDisablePolicy] = useState<DisablePolicy>("graceful");
  const [internalTesters, setInternalTesters] = useState("");
  const [reason, setReason] = useState("");
  const [workspaceId, setWorkspaceId] = useState("default");
  const [workspaceMode, setWorkspaceMode] =
    useState<AvailabilityMode>("ENABLED");
  const [workspaceReason, setWorkspaceReason] = useState("");
  const [impact, setImpact] = useState<FeatureImpact | null>(null);
  const [history, setHistory] = useState<FeatureAuditEvent[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "availability" | "kill-switch" | null
  >(null);
  const [moduleSettings, setModuleSettings] =
    useState<PresentationModuleSettings | null>(null);
  const [savedModuleSettings, setSavedModuleSettings] =
    useState<PresentationModuleSettings | null>(null);
  const [moduleSettingsVersion, setModuleSettingsVersion] = useState(1);
  const [sourceCatalog, setSourceCatalog] = useState<
    PresentationSourceDescriptor[]
  >([]);
  const [sourceReason, setSourceReason] = useState("");

  useEffect(() => {
    if (!summary || !open) return;
    setTab("overview");
    setMode(summary.configuration.availabilityMode);
    setLifecycle(
      summary.configuration.lifecycleStatus ??
        summary.definition.lifecycleStatus,
    );
    setMaintenanceMessage(summary.configuration.maintenanceMessage ?? "");
    setDisablePolicy(summary.configuration.disablePolicy);
    setInternalTesters(summary.configuration.internalTesters.join(", "));
    setReason("");
    setFeedback(null);
    setError(null);
    void loadAuditData(summary.definition.key);
    if (summary.definition.key === "presentations")
      void loadPresentationSettings();
    else {
      setModuleSettings(null);
      setSavedModuleSettings(null);
      setSourceCatalog([]);
    }
  }, [open, summary]);

  const children = useMemo(
    () =>
      allModules.filter(
        (item) => item.definition.parentKey === summary?.definition.key,
      ),
    [allModules, summary?.definition.key],
  );
  const moduleSettingsDirty =
    JSON.stringify(moduleSettings) !== JSON.stringify(savedModuleSettings);

  async function loadAuditData(key: string) {
    try {
      const [impactResponse, historyResponse] = await Promise.all([
        studioFetch(`/api/admin/features/${key}/impact`, {
          credentials: "include",
        }),
        studioFetch(`/api/admin/features/${key}/history`, {
          credentials: "include",
        }),
      ]);
      if (impactResponse.ok)
        setImpact((await impactResponse.json()) as FeatureImpact);
      if (historyResponse.ok)
        setHistory(
          ((await historyResponse.json()) as { events?: FeatureAuditEvent[] })
            .events ?? [],
        );
    } catch {
      setImpact(null);
    }
  }

  async function loadPresentationSettings() {
    try {
      const response = await studioFetch(
        "/api/admin/modules/presentations/settings",
        { credentials: "include" },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const value = (await response.json()) as {
        global: { settings: PresentationModuleSettings; version: number };
        catalog: PresentationSourceDescriptor[];
      };
      setModuleSettings(structuredClone(value.global.settings));
      setSavedModuleSettings(structuredClone(value.global.settings));
      setModuleSettingsVersion(value.global.version);
      setSourceCatalog(value.catalog);
    } catch {
      setError(
        t(
          "settings:modules.sourceSettingsLoadError",
          "Não foi possível carregar as fontes de apresentação.",
        ),
      );
    }
  }

  async function saveOverview() {
    if (!summary) return;
    setError(null);
    try {
      const response = await studioFetch(
        `/api/admin/features/${summary.definition.key}/configuration`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: mode,
            lifecycleStatus: lifecycle,
            maintenanceMessage:
              mode === "MAINTENANCE" ? maintenanceMessage.trim() || null : null,
            disablePolicy,
            internalTesters: internalTesters
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean),
            reason: reason.trim() || null,
          }),
        },
      );
      if (!response.ok)
        throw new Error(
          ((await response.json().catch(() => ({}))) as { error?: string })
            .error ?? `HTTP ${response.status}`,
        );
      setFeedback(
        t("settings:modules.saved", "Configuração do módulo atualizada."),
      );
      await onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Save failed");
    }
  }

  async function saveWorkspaceOverride() {
    if (!summary || summary.definition.isSystemCritical || !workspaceId.trim())
      return;
    try {
      const response = await studioFetch(
        `/api/admin/workspaces/${encodeURIComponent(workspaceId.trim())}/features/${summary.definition.key}`,
        {
          method: "PATCH",
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            availabilityMode: workspaceMode,
            reason: workspaceReason.trim() || "Workspace override via UI",
          }),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setWorkspaceReason("");
      setFeedback(
        t("settings:modules.workspaceSaved", "Override do workspace salvo."),
      );
      await onSaved();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Workspace override failed",
      );
    }
  }

  async function removeWorkspaceOverride(workspace: string) {
    if (!summary || summary.definition.isSystemCritical) return;
    await studioFetch(
      `/api/admin/workspaces/${encodeURIComponent(workspace)}/features/${summary.definition.key}`,
      {
        method: "PATCH",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({ availabilityMode: null }),
      },
    );
    await onSaved();
  }

  async function confirmAvailability() {
    setConfirmAction(null);
    await saveOverview();
  }

  async function toggleKillSwitch() {
    if (!summary) return;
    setConfirmAction(null);
    const active = !summary.configuration.killSwitchActive;
    const response = await studioFetch(
      `/api/admin/features/${summary.definition.key}/kill-switch`,
      {
        method: "POST",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          active,
          disablePolicy: "immediate",
          reason: reason.trim() || "Kill switch changed from Module Manager",
        }),
      },
    );
    if (!response.ok) {
      setError(
        ((await response.json().catch(() => ({}))) as { error?: string })
          .error ?? `HTTP ${response.status}`,
      );
      return;
    }
    setFeedback(
      t("settings:modules.saved", "Configuração do módulo atualizada."),
    );
    await onSaved();
  }

  async function savePresentationSettings() {
    if (
      !moduleSettings ||
      !moduleSettingsDirty ||
      sourceReason.trim().length < 3
    )
      return;
    const response = await studioFetch(
      "/api/admin/modules/presentations/settings",
      {
        method: "PUT",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          settings: moduleSettings,
          reason: sourceReason.trim(),
          expectedVersion: moduleSettingsVersion,
        }),
      },
    );
    const value = (await response.json().catch(() => ({}))) as {
      result?: { settings: PresentationModuleSettings; version: number };
      message?: string;
    };
    if (!response.ok || !value.result) {
      setError(value.message ?? `HTTP ${response.status}`);
      return;
    }
    setModuleSettings(structuredClone(value.result.settings));
    setSavedModuleSettings(structuredClone(value.result.settings));
    setModuleSettingsVersion(value.result.version);
    setSourceReason("");
    setFeedback(
      t(
        "settings:modules.sourceSettingsSaved",
        "Fontes de apresentação atualizadas.",
      ),
    );
  }

  async function rollback(eventId?: string) {
    if (!summary) return;
    const response = await studioFetch(
      `/api/admin/features/${summary.definition.key}/rollback`,
      {
        method: "POST",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          auditEventId: eventId,
          reason: "Rollback triggered from Module Manager UI",
        }),
      },
    );
    if (!response.ok) {
      setError(`HTTP ${response.status}`);
      return;
    }
    setFeedback(
      t("settings:modules.rollbackDone", "Alteração revertida com sucesso."),
    );
    await onSaved();
  }

  if (!summary) return null;
  const title = `${summary.definition.name} · ${summary.definition.key}`;
  const hasDependents = allModules.some(
    (item) =>
      item.definition.parentKey === summary.definition.key ||
      item.definition.dependencies.includes(summary.definition.key),
  );

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        title={title}
        description={summary.definition.description}
        footer={
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("common:close", "Fechar")}
          </Button>
        }
      >
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-5 gap-1 overflow-x-auto">
            {(
              [
                "overview",
                "features",
                "dependencies",
                "access",
                "history",
              ] as const
            ).map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                data-testid={`module-config-tab-${value}`}
                className="px-2 py-2 text-[11px]"
              >
                {t(`settings:modules.configTabs.${value}`, value)}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <ConfigSummary summary={summary} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={t(
                  "settings:modules.availabilityMode",
                  "Disponibilidade",
                )}
              >
                <Select
                  value={mode}
                  disabled={summary.definition.isSystemCritical}
                  onChange={(event) =>
                    setMode(event.target.value as AvailabilityMode)
                  }
                  className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="detail-availability-select"
                >
                  {AVAILABILITY_MODES.map((value) => (
                    <option key={value} value={value}>
                      {t(`settings:modules.modes.${value}`, value)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("settings:modules.lifecycle", "Maturidade")}>
                <Select
                  value={lifecycle}
                  onChange={(event) =>
                    setLifecycle(event.target.value as LifecycleStatus)
                  }
                  className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {LIFECYCLE_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {t(`settings:modules.lifecycleStatuses.${value}`, value)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {mode === "MAINTENANCE" && (
              <Field
                label={t(
                  "settings:modules.maintenanceMessage",
                  "Mensagem de manutenção",
                )}
              >
                <Input
                  value={maintenanceMessage}
                  onChange={(event) =>
                    setMaintenanceMessage(event.target.value)
                  }
                  data-testid="detail-maintenance-message"
                  className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </Field>
            )}
            <Field
              label={t(
                "settings:modules.disablePolicy",
                "Política de desativação",
              )}
            >
              <Select
                value={disablePolicy}
                onChange={(event) =>
                  setDisablePolicy(event.target.value as DisablePolicy)
                }
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="detail-disable-policy"
              >
                <option value="graceful">Graceful</option>
                <option value="immediate">Imediata</option>
              </Select>
            </Field>
            <Field
              label={t(
                "settings:modules.internalTesters",
                "Testadores internos (IDs separados por vírgula)",
              )}
            >
              <Input
                value={internalTesters}
                onChange={(event) => setInternalTesters(event.target.value)}
                data-testid="detail-internal-testers"
                className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </Field>
            <Field
              label={t(
                "settings:modules.reason",
                "Motivo da alteração (auditoria)",
              )}
            >
              <Input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                data-testid="detail-reason-input"
                className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </Field>
            {feedback && (
              <p
                role="status"
                className="text-xs text-emerald-600 dark:text-emerald-400"
              >
                {feedback}
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-600"
              >
                {error}
              </p>
            )}
            <Button
              onClick={() => {
                if (
                  mode === "DISABLED" ||
                  mode === "MAINTENANCE" ||
                  summary.activeSessionsCount > 0 ||
                  hasDependents
                )
                  setConfirmAction("availability");
                else void saveOverview();
              }}
              disabled={saving || summary.definition.isSystemCritical}
              data-testid="detail-save-btn"
              className="w-full"
            >
              {t("settings:modules.saveChanges", "Salvar alterações")}
            </Button>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                  {t(
                    "settings:modules.killSwitchTitle",
                    "Recurso temporariamente suspenso",
                  )}
                </h3>
                <Badge variant="outline" className="text-[10px]">
                  {summary.configuration.killSwitchActive
                    ? t("settings:modules.active", "Ativo")
                    : t("settings:modules.inactive", "Inativo")}
                </Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={saving || summary.definition.isSystemCritical}
                data-testid="kill-switch-btn"
                onClick={() => setConfirmAction("kill-switch")}
                className="w-full border-rose-500/30 text-xs text-rose-500"
              >
                {summary.configuration.killSwitchActive
                  ? t("settings:modules.killSwitchOff", "Desativar Kill Switch")
                  : t("settings:modules.killSwitchOn", "Ativar Kill Switch")}
              </Button>
            </div>
            <WorkspaceOverrides
              summary={summary}
              workspaceId={workspaceId}
              workspaceMode={workspaceMode}
              workspaceReason={workspaceReason}
              setWorkspaceId={setWorkspaceId}
              setWorkspaceMode={setWorkspaceMode}
              setWorkspaceReason={setWorkspaceReason}
              onSave={saveWorkspaceOverride}
              onRemove={removeWorkspaceOverride}
            />
          </TabsContent>

          <TabsContent value="features" className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">
                {t(
                  "settings:modules.config.features",
                  "Features e operações vinculadas",
                )}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {children.length
                  ? children.map((child) => child.definition.name).join(" · ")
                  : t(
                      "settings:modules.config.noChildren",
                      "Nenhum recurso filho direto.",
                    )}
              </p>
            </div>
            {summary.definition.key === "presentations" && moduleSettings ? (
              <PresentationSettings
                settings={moduleSettings}
                catalog={sourceCatalog}
                reason={sourceReason}
                dirty={moduleSettingsDirty}
                onChange={setModuleSettings}
                onReasonChange={setSourceReason}
                onSave={() => void savePresentationSettings()}
              />
            ) : (
              <Card className="border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                {t(
                  "settings:modules.config.featuresDescription",
                  "Os recursos vinculados são governados pelo catálogo e pelas permissões do módulo pai.",
                )}
              </Card>
            )}
          </TabsContent>

          <TabsContent value="dependencies" className="space-y-4">
            <ImpactPanel
              summary={summary}
              impact={impact}
              children={children}
            />
          </TabsContent>
          <TabsContent value="access" className="space-y-4">
            <AccessPanel summary={summary} onNavigatePath={onNavigatePath} />
          </TabsContent>
          <TabsContent value="history" className="space-y-3">
            <HistoryPanel history={history} onRollback={rollback} />
          </TabsContent>
        </Tabs>
      </Sheet>
      <ModuleCriticalConfirmDialog
        open={confirmAction !== null}
        summary={summary}
        nextMode={mode}
        action={confirmAction ?? "availability"}
        onOpenChange={(value) => !value && setConfirmAction(null)}
        onConfirm={
          confirmAction === "kill-switch"
            ? toggleKillSwitch
            : confirmAvailability
        }
      />
    </>
  );
}

function ConfigSummary({ summary }: { summary: AdminFeatureSummary }) {
  const { t } = useTranslation("settings");
  return (
    <div className="grid gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs sm:grid-cols-2">
      <div>
        <span className="text-muted-foreground">
          {t("settings:modules.name", "Nome")}
        </span>
        <p className="font-medium text-foreground">{summary.definition.name}</p>
      </div>
      <div>
        <span className="text-muted-foreground">
          {t("settings:modules.key", "Chave")}
        </span>
        <p className="font-mono text-foreground">{summary.definition.key}</p>
      </div>
      <div>
        <span className="text-muted-foreground">
          {t("settings:modules.version", "Versão")}
        </span>
        <p className="text-foreground">{summary.definition.version}</p>
      </div>
      <div>
        <span className="text-muted-foreground">
          {t("settings:modules.effective", "Efetivo")}
        </span>
        <p className="font-medium text-foreground">
          {summary.effectiveDecision.availabilityMode}
          {summary.effectiveDecision.blockedByKey
            ? ` · ${summary.effectiveDecision.blockedByKey}`
            : ""}
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5 text-xs">
      <span className="font-semibold text-foreground">{label}</span>
      {children}
    </label>
  );
}

function WorkspaceOverrides({
  summary,
  workspaceId,
  workspaceMode,
  workspaceReason,
  setWorkspaceId,
  setWorkspaceMode,
  setWorkspaceReason,
  onSave,
  onRemove,
}: {
  summary: AdminFeatureSummary;
  workspaceId: string;
  workspaceMode: AvailabilityMode;
  workspaceReason: string;
  setWorkspaceId: (value: string) => void;
  setWorkspaceMode: (value: AvailabilityMode) => void;
  setWorkspaceReason: (value: string) => void;
  onSave: () => void;
  onRemove: (workspace: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <h3 className="text-xs font-semibold">
        {t("settings:modules.workspaceOverrides", "Overrides por Workspace")}
      </h3>
      {summary.definition.isSystemCritical && (
        <p className="text-xs text-muted-foreground">
          {t(
            "settings:modules.workspaceOverridesProtected",
            "Overrides não estão disponíveis para componentes críticos do sistema.",
          )}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          value={workspaceId}
          disabled={summary.definition.isSystemCritical}
          onChange={(event) => setWorkspaceId(event.target.value)}
          placeholder="workspace-id"
          data-testid="workspace-override-id"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Select
          value={workspaceMode}
          disabled={summary.definition.isSystemCritical}
          onChange={(event) =>
            setWorkspaceMode(event.target.value as AvailabilityMode)
          }
          className="h-9 rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {AVAILABILITY_MODES.map((value) => (
            <option key={value} value={value}>
              {t(`settings:modules.shortModes.${value}`, value)}
            </option>
          ))}
        </Select>
      </div>
      <Input
        value={workspaceReason}
        disabled={summary.definition.isSystemCritical}
        onChange={(event) => setWorkspaceReason(event.target.value)}
        placeholder={t("settings:modules.reason", "Motivo da alteração")}
        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button
        variant="outline"
        size="sm"
        onClick={onSave}
        disabled={summary.definition.isSystemCritical}
        data-testid="workspace-override-save"
        className="text-xs"
      >
        {t("settings:modules.apply", "Aplicar")}
      </Button>
      {summary.workspaceOverrides.length > 0 && (
        <div className="space-y-1.5 border-t border-border/60 pt-2">
          {summary.workspaceOverrides.map((override) => (
            <div
              key={override.scopeId}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono">
                {override.scopeId} → {override.availabilityMode}
              </span>
              <button
                type="button"
                onClick={() => onRemove(override.scopeId)}
                disabled={summary.definition.isSystemCritical}
                className="text-rose-500 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("common:remove", "Remover")}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PresentationSettings({
  settings,
  catalog,
  reason,
  dirty,
  onChange,
  onReasonChange,
  onSave,
}: {
  settings: PresentationModuleSettings;
  catalog: PresentationSourceDescriptor[];
  reason: string;
  dirty: boolean;
  onChange: (value: PresentationModuleSettings) => void;
  onReasonChange: (value: string) => void;
  onSave: () => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <h3 className="text-xs font-semibold">
        {t(
          "settings:modules.presentationSources.title",
          "Fontes de apresentação",
        )}
      </h3>
      <div className="space-y-2">
        {catalog.map((source) => (
          <label
            key={source.id}
            className="flex items-center justify-between gap-3 rounded-md border border-border/70 p-2 text-xs"
          >
            <span>{source.id}</span>
            <input
              type="checkbox"
              checked={settings.sources[source.id]?.enabled ?? false}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) =>
                onChange({
                  ...settings,
                  sources: {
                    ...settings.sources,
                    [source.id]: { enabled: event.target.checked },
                  },
                })
              }
            />
          </label>
        ))}
      </div>
      <Select
        value={settings.existingPresentationPolicy}
        onChange={(event) =>
          onChange({
            ...settings,
            existingPresentationPolicy: event.target
              .value as PresentationModuleSettings["existingPresentationPolicy"],
          })
        }
        className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      </Select>
      <Input
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        placeholder={t(
          "settings:modules.presentationSources.reason",
          "Motivo da alteração (obrigatório)",
        )}
        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button
        onClick={onSave}
        disabled={!dirty || reason.trim().length < 3}
        size="sm"
      >
        {t("settings:modules.saveChanges", "Salvar alterações")}
      </Button>
    </div>
  );
}

function ImpactPanel({
  summary,
  impact,
  children,
}: {
  summary: AdminFeatureSummary;
  impact: FeatureImpact | null;
  children: AdminFeatureSummary[];
}) {
  const { t } = useTranslation("settings");
  return (
    <>
      <Card className="space-y-3 border-border bg-muted/20 p-4">
        <h3 className="text-sm font-semibold">
          {t("settings:modules.impactTitle", "Impacto operacional")}
        </h3>
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <span>
            {t("settings:modules.confirm.risk", "Risco")}:{" "}
            <strong className="text-foreground">
              {impact?.riskLevel ?? "—"}
            </strong>
          </span>
          <span>
            {t("settings:modules.confirm.dependents", "Dependentes")}:{" "}
            <strong className="text-foreground">
              {impact?.transitiveDependents.length ?? "—"}
            </strong>
          </span>
          <span>
            {t("settings:modules.confirm.sessionsShort", "Sessões")}:{" "}
            <strong className="text-foreground">
              {impact?.activeSessionsCount ?? summary.activeSessionsCount}
            </strong>
          </span>
          <span>
            {t("settings:modules.confirm.overrides", "Overrides")}:{" "}
            <strong className="text-foreground">
              {impact?.workspaceOverridesCount ??
                summary.workspaceOverrides.length}
            </strong>
          </span>
        </div>
        {impact?.transitiveDependents.length ? (
          <p className="break-words text-[11px] text-muted-foreground">
            {impact.transitiveDependents.join(", ")}
          </p>
        ) : null}
      </Card>
      <Card className="border-border p-4 text-xs">
        <h3 className="font-semibold">
          {t("settings:modules.config.children", "Filhos diretos")}
        </h3>
        <p className="mt-2 text-muted-foreground">
          {children.length
            ? children.map((child) => child.definition.name).join(" · ")
            : "—"}
        </p>
        <p className="mt-3 text-muted-foreground">
          {t("settings:modules.config.dependencies", "Dependências")}:{" "}
          {summary.definition.dependencies.join(", ") || "—"}
        </p>
      </Card>
    </>
  );
}

function AccessPanel({
  summary,
  onNavigatePath,
}: {
  summary: AdminFeatureSummary;
  onNavigatePath?: (path: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <Card className="space-y-4 border-border p-4 text-xs">
      <div>
        <h3 className="font-semibold">
          {t("settings:modules.config.access", "Acesso e permissões")}
        </h3>
        <p className="mt-1 text-muted-foreground">
          {t(
            "settings:modules.config.accessDescription",
            "As permissões efetivas continuam sob o RBAC do servidor.",
          )}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="font-medium text-foreground">defaultPermissions</p>
          <p className="mt-1 break-words text-muted-foreground">
            {summary.definition.defaultPermissions.join(", ") || "—"}
          </p>
        </div>
        <div>
          <p className="font-medium text-foreground">operations</p>
          <p className="mt-1 break-words text-muted-foreground">
            {summary.definition.operations.join(", ") || "—"}
          </p>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onNavigatePath?.("/settings/roles")}
        className="text-xs"
      >
        {t("settings:modules.config.rolesLink", "Perfis e permissões")}
      </Button>
    </Card>
  );
}

function HistoryPanel({
  history,
  onRollback,
}: {
  history: FeatureAuditEvent[];
  onRollback: (eventId?: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <div className="space-y-3">
      {history.length === 0 ? (
        <Card className="border-border p-4 text-xs text-muted-foreground">
          {t(
            "settings:modules.overview.auditEmpty",
            "Nenhuma alteração registrada ainda.",
          )}
        </Card>
      ) : (
        history.map((event) => (
          <Card key={event.id} className="space-y-2 border-border p-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold">{event.action}</span>
              <span className="text-[10px] text-muted-foreground">
                {new Date(event.timestamp).toLocaleString()}
              </span>
            </div>
            <p className="text-muted-foreground">
              {event.actorId} · {event.scopeType}:{event.scopeId}
              {event.reason ? ` · ${event.reason}` : ""}
            </p>
            {event.previousState && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-[11px]"
                onClick={() => onRollback(event.id)}
              >
                <RotateCcw className="h-3 w-3" />
                {t("settings:modules.rollback", "Reverter")}
              </Button>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
