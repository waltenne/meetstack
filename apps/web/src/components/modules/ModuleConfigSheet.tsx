import { type RefObject, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Card,
  ConfigurationDialog,
  DialogClose,
  Input,
  studioFetch,
  Select,
} from "@meetstack/ui";
import {
  Blocks,
  GitBranch,
  History,
  Info,
  Power,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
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

import {
  ConfigSummary,
  Field,
  WorkspaceOverrides,
  PresentationSettings,
  ImpactPanel,
  AccessPanel,
  HistoryPanel,
} from "./ModuleConfigPanels.js";
import { ADMIN_HEADERS } from "../settings/panels/shared.js";

export function ModuleConfigSheet({
  fallbackFocusRef,
  open,
  summary,
  allModules,
  saving = false,
  onOpenChange,
  onSaved,
  onNavigatePath,
}: {
  fallbackFocusRef: RefObject<HTMLElement | null>;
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
  const [localSaving, setLocalSaving] = useState(false);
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
    setWorkspaceReason("");
    setFeedback(null);
    setError(null);
    void loadAuditData(summary.definition.key);
  }, [open, summary]);

  // Refreshing availability must not replace an unsaved sources draft.
  const moduleKey = summary?.definition.key;
  useEffect(() => {
    if (!open || !moduleKey) return;
    setSourceReason("");
    setModuleSettings(null);
    setSavedModuleSettings(null);
    setSourceCatalog([]);
    if (moduleKey !== "presentations") return;
    const controller = new AbortController();
    void loadPresentationSettings(controller.signal);
    return () => controller.abort();
  }, [open, moduleKey]);

  const children = useMemo(
    () =>
      allModules.filter(
        (item) => item.definition.parentKey === summary?.definition.key,
      ),
    [allModules, summary?.definition.key],
  );
  const moduleSettingsDirty =
    JSON.stringify(moduleSettings) !== JSON.stringify(savedModuleSettings);
  const overviewDirty = summary
    ? mode !== summary.configuration.availabilityMode ||
      lifecycle !==
        (summary.configuration.lifecycleStatus ??
          summary.definition.lifecycleStatus) ||
      maintenanceMessage !== (summary.configuration.maintenanceMessage ?? "") ||
      disablePolicy !== summary.configuration.disablePolicy ||
      internalTesters !== summary.configuration.internalTesters.join(", ") ||
      reason.trim().length > 0 ||
      workspaceReason.trim().length > 0 ||
      sourceReason.trim().length > 0
    : false;
  const isDirty = overviewDirty || moduleSettingsDirty;
  const isSubmitting = saving || localSaving;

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

  async function loadPresentationSettings(signal: AbortSignal) {
    try {
      const response = await studioFetch(
        "/api/admin/modules/presentations/settings",
        { credentials: "include", signal },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const value = (await response.json()) as {
        global: { settings: PresentationModuleSettings; version: number };
        catalog: PresentationSourceDescriptor[];
      };
      if (signal.aborted) return;
      setModuleSettings(structuredClone(value.global.settings));
      setSavedModuleSettings(structuredClone(value.global.settings));
      setModuleSettingsVersion(value.global.version);
      setSourceCatalog(value.catalog);
    } catch {
      if (signal.aborted) return;
      setError(
        t(
          "settings:modules.sourceSettingsLoadError",
          "Não foi possível carregar as fontes de apresentação.",
        ),
      );
    }
  }

  async function saveOverview() {
    if (!summary || isSubmitting) return;
    setLocalSaving(true);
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
    } finally {
      setLocalSaving(false);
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
      <ConfigurationDialog
        fallbackFocusRef={fallbackFocusRef}
        open={open}
        onOpenChange={(next) => {
          if (!next && confirmAction) setConfirmAction(null);
          else onOpenChange(next);
        }}
        size="xl"
        icon={<Blocks className="h-4 w-4" />}
        title={title}
        description={summary.definition.description}
        status={
          <Badge variant="outline" className="text-[10px]">
            {summary.configuration.killSwitchActive
              ? t("settings:modules.killSwitchOn", "Kill Switch ativo")
              : t(
                  `settings:modules.modes.${summary.configuration.availabilityMode}`,
                  summary.configuration.availabilityMode,
                )}
          </Badge>
        }
        activeTab={tab}
        onTabChange={setTab}
        isDirty={isDirty}
        isSubmitting={isSubmitting}
        errorMessage={error}
        successMessage={feedback}
        closeLabel={t("common:close", "Fechar")}
        discardTitle={t(
          "settings:modules.discardTitle",
          "Descartar alterações não salvas?",
        )}
        discardDescription={t(
          "settings:modules.discardDescription",
          "Você possui alterações não salvas. Se fechar agora, essas alterações serão perdidas.",
        )}
        discardConfirmLabel={t("settings:modules.discardConfirm", "Descartar")}
        discardCancelLabel={t(
          "settings:modules.discardCancel",
          "Continuar editando",
        )}
        testId="module-config-dialog"
        tabs={[
          {
            id: "overview",
            label: t("settings:modules.configTabs.overview", "Visão geral"),
            icon: Info,
            testId: "module-config-tab-overview",
            content: (
              <div className="space-y-4">
                <ConfigSummary summary={summary} />
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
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
                    className="w-full border-destructive/30 text-xs text-destructive hover:bg-destructive/10 sm:w-auto"
                  >
                    {summary.configuration.killSwitchActive
                      ? t(
                          "settings:modules.killSwitchOff",
                          "Desativar Kill Switch",
                        )
                      : t(
                          "settings:modules.killSwitchOn",
                          "Ativar Kill Switch",
                        )}
                  </Button>
                </div>
              </div>
            ),
          },
          {
            id: "availability",
            label: t(
              "settings:modules.configTabs.availability",
              "Disponibilidade",
            ),
            icon: Power,
            testId: "module-config-tab-availability",
            content: (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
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
                          {t(
                            `settings:modules.lifecycleStatuses.${value}`,
                            value,
                          )}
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
                <div className="grid gap-4 sm:grid-cols-2">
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
                </div>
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
                  className="w-full sm:w-auto"
                >
                  {t("settings:modules.saveChanges", "Salvar alterações")}
                </Button>
              </div>
            ),
          },
          {
            id: "features",
            label: t("settings:modules.configTabs.features", "Features"),
            icon: Blocks,
            testId: "module-config-tab-features",
            content: (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    {t(
                      "settings:modules.config.features",
                      "Features e operações vinculadas",
                    )}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {children.length
                      ? children
                          .map((child) => child.definition.name)
                          .join(" · ")
                      : t(
                          "settings:modules.config.noChildren",
                          "Nenhum recurso filho direto.",
                        )}
                  </p>
                </div>
                {summary.definition.key === "presentations" &&
                moduleSettings ? (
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
              </div>
            ),
          },
          {
            id: "dependencies",
            label: t(
              "settings:modules.configTabs.dependencies",
              "Dependências",
            ),
            icon: GitBranch,
            testId: "module-config-tab-dependencies",
            content: (
              <ImpactPanel
                summary={summary}
                impact={impact}
                children={children}
              />
            ),
          },
          {
            id: "access",
            label: t("settings:modules.configTabs.access", "Acesso"),
            icon: ShieldCheck,
            testId: "module-config-tab-access",
            content: (
              <div className="space-y-5">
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
                <AccessPanel
                  summary={summary}
                  onNavigatePath={onNavigatePath}
                />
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
              </div>
            ),
          },
          {
            id: "history",
            label: t("settings:modules.configTabs.history", "Histórico"),
            icon: History,
            testId: "module-config-tab-history",
            content: <HistoryPanel history={history} onRollback={rollback} />,
          },
        ]}
        footer={
          <DialogClose asChild>
            <Button variant="outline" size="sm" disabled={isSubmitting}>
              {t("common:close", "Fechar")}
            </Button>
          </DialogClose>
        }
      />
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
