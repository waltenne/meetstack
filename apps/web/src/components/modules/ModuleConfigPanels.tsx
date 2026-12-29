import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { Button, Card, Input, Select } from "@meetstack/ui";
import type {
  AdminFeatureSummary,
  AvailabilityMode,
  FeatureAuditEvent,
  FeatureImpact,
  PresentationModuleSettings,
  PresentationSourceDescriptor,
} from "@meetstack/contracts";
import { AVAILABILITY_MODES } from "../../lib/module-domains.js";

export function ConfigSummary({ summary }: { summary: AdminFeatureSummary }) {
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

export function Field({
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

export function WorkspaceOverrides({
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

export function PresentationSettings({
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

export function ImpactPanel({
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

export function AccessPanel({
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

export function HistoryPanel({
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
