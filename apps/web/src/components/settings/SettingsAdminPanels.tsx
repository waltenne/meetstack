import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  HardDrive,
  History,
  Info,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  Switch,
  Textarea,
  cn,
} from "@meetstack/ui";
import type {
  InfrastructureReport,
  InfrastructureServiceItem,
  InfrastructureServiceState,
  SystemAbout,
  WorkspaceSettings,
} from "@meetstack/contracts";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";
import { AccentColorPicker } from "./AccentColorPicker.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { useWorkspaceSettings } from "../../context/WorkspaceSettingsContext.js";
import { formatRegionalDateTime } from "../../lib/regional-format.js";

const ADMIN_HEADERS = {
  "Content-Type": "application/json",
  "x-workspace-id": "default",
  "x-user-id": "admin",
  "x-user-role": "admin",
};

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

export function WorkspaceSettingsPanel() {
  const { t } = useTranslation("settings");
  const { preferences } = useUserPreferences();
  const {
    settings: serverState,
    loading,
    setPreviewAccentColor,
    commitSettings,
  } = useWorkspaceSettings();
  const [name, setName] = useState("MeetStack Workspace");
  const [description, setDescription] = useState("");
  const [accentColor, setAccentColor] = useState("#356c58");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!serverState) return;
    setName(serverState.name);
    setDescription(serverState.description);
    setAccentColor(serverState.accentColor);
  }, [serverState]);

  useEffect(
    () => () => {
      setPreviewAccentColor(null);
    },
    [setPreviewAccentColor],
  );

  const isDirty = useMemo(() => {
    if (!serverState) return false;
    return (
      name !== serverState.name ||
      description !== serverState.description ||
      accentColor.toLowerCase() !== serverState.accentColor.toLowerCase()
    );
  }, [serverState, name, description, accentColor]);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/settings/workspace", {
        method: "PATCH",
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          name,
          description,
          accentColor,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated = (await res.json()) as WorkspaceSettings;
      commitSettings(updated);
      setStatusMsg(
        t("settings:workspace.saved", "Configurações do workspace salvas."),
      );
    } catch {
      if (serverState) {
        setAccentColor(serverState.accentColor);
      }
      setPreviewAccentColor(null);
      setStatusMsg(
        t("settings:workspace.saveError", "Falha ao salvar alterações."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!serverState) return;
    setName(serverState.name);
    setDescription(serverState.description);
    setAccentColor(serverState.accentColor);
    setPreviewAccentColor(null);
  };

  if (loading && !serverState) {
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        {t("settings:loading", "Carregando configurações...")}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="settings-workspace-panel">
      <SettingsSection
        title={t("settings:workspace.title", "Informações do Workspace")}
        description={t(
          "settings:workspace.desc",
          "Identidade e padrões compartilhados do workspace ativo.",
        )}
        scope="WORKSPACE"
      >
        <SettingsRow title={t("settings:workspace.name", "Nome do workspace")}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-64 h-8 text-xs"
            data-testid="workspace-name-input"
          />
        </SettingsRow>

        <SettingsRow title={t("settings:workspace.description", "Descrição")}>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full sm:w-96 min-h-20 text-xs resize-y"
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={t("settings:workspace.identityTitle", "Identidade visual")}
        description={t(
          "settings:workspace.identityDesc",
          "A cor é compartilhada neste workspace e preserva os estados semânticos de sucesso, alerta e erro.",
        )}
        scope="WORKSPACE"
      >
        <div className="p-4">
          <AccentColorPicker
            value={accentColor}
            language={preferences.language}
            onChange={(color) => {
              setAccentColor(color);
              setPreviewAccentColor(color);
            }}
          />
        </div>
      </SettingsSection>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {isDirty
            ? t("settings:workspace.pendingChanges", "Alterações pendentes")
            : (statusMsg ?? "")}
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDiscard}
              className="text-xs"
            >
              {t("settings:workspace.discard", "Descartar")}
            </Button>
          )}
          <Button
            size="sm"
            disabled={!isDirty || saving}
            onClick={() => void handleSave()}
            data-testid="workspace-save-btn"
            className="text-xs"
          >
            {saving
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:workspace.save", "Salvar alterações")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function InfrastructureCenterPanel() {
  const { t } = useTranslation("settings");
  const { preferences } = useUserPreferences();
  const [report, setReport] = useState<InfrastructureReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedService, setSelectedService] =
    useState<InfrastructureServiceItem | null>(null);

  const fetchInfra = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/infrastructure");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as InfrastructureReport;
      setReport(data);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchInfra();
  }, [fetchInfra]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchInfra();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchInfra]);

  const statusMeta = (status: InfrastructureServiceState) => {
    switch (status) {
      case "operational":
        return {
          label: t("settings:infra.states.operational", "Operacional"),
          badge:
            "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
        };
      case "degraded":
        return {
          label: t("settings:infra.states.degraded", "Degradado"),
          badge: "bg-amber-500/10 text-amber-500 border-amber-500/20",
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
        };
      case "offline":
        return {
          label: t("settings:infra.states.offline", "Indisponível"),
          badge: "bg-muted text-muted-foreground border-border",
          icon: <WifiOff className="w-3.5 h-3.5 text-muted-foreground" />,
        };
      case "checking":
        return {
          label: t("settings:infra.states.checking", "Verificando"),
          badge: "bg-sky-500/10 text-sky-500 border-sky-500/20",
          icon: <RefreshCw className="w-3.5 h-3.5 text-sky-500 animate-spin" />,
        };
      default:
        return {
          label: t("settings:infra.states.unknown", "Desconhecido"),
          badge: "bg-muted text-muted-foreground border-border",
          icon: <Info className="w-3.5 h-3.5 text-muted-foreground" />,
        };
    }
  };

  const modeLabel = (mode: string) => t(`settings:infra.modes.${mode}`, mode);

  const serviceIcon = (key: string) => {
    switch (key) {
      case "fastify":
        return <Server className="w-4 h-4 text-primary" />;
      case "postgresql":
        return <Database className="w-4 h-4 text-primary" />;
      case "redis":
        return <Activity className="w-4 h-4 text-primary" />;
      default:
        return <HardDrive className="w-4 h-4 text-primary" />;
    }
  };

  const overall = error
    ? statusMeta("offline")
    : statusMeta(report?.overallStatus ?? (loading ? "checking" : "unknown"));

  return (
    <div className="space-y-6" data-testid="settings-infrastructure-panel">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card/60">
        <div className="flex items-center gap-3">
          {overall.icon}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                {overall.label}
              </span>
              <Badge
                variant="outline"
                className="text-[10px] bg-primary/10 text-primary border-primary/20"
              >
                {t("settings:infra.localFirst", "Local-First")}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
              <span>v{report?.version ?? "0.1.0"}</span>
              <span>•</span>
              <span>env: {report?.environment ?? "local"}</span>
              {report?.uptime !== undefined && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatUptime(report.uptime)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground">
            <span>
              {t("settings:infra.autoRefresh", "Atualização automática")}
              {autoRefresh ? " · 30s" : ""}
            </span>
            <Switch
              checked={autoRefresh}
              onCheckedChange={setAutoRefresh}
              aria-label={t(
                "settings:infra.autoRefresh",
                "Atualização automática",
              )}
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchInfra()}
            disabled={loading}
            data-testid="infra-refresh-btn"
            className="h-8 text-xs gap-1.5"
          >
            <RefreshCw
              className={cn("w-3.5 h-3.5", loading && "animate-spin")}
            />
            <span>{t("settings:infra.refresh", "Atualizar")}</span>
          </Button>
        </div>
      </div>

      {/* Compact Operational Service Table */}
      <Card className="border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 border-b border-border text-muted-foreground">
              <tr>
                <th className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colService", "Serviço")}
                </th>
                <th className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colCategory", "Categoria")}
                </th>
                <th className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colStatus", "Estado")}
                </th>
                <th className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colLatency", "Latência")}
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  {t("settings:infra.colMode", "Modo")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {(report?.services ?? []).map((svc) => {
                const meta = statusMeta(svc.status);
                return (
                  <tr
                    key={svc.key}
                    onClick={() => setSelectedService(svc)}
                    data-testid={`infra-service-row-${svc.key}`}
                    className="hover:bg-muted/30 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5 font-medium text-foreground">
                        {serviceIcon(svc.key)}
                        <span>{svc.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {svc.category}
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant="outline"
                        className={cn("gap-1 text-[11px]", meta.badge)}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-mono text-muted-foreground">
                      {svc.latencyMs !== null ? `${svc.latencyMs}ms` : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                      {modeLabel(svc.mode)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Local-First Note */}
      <div className="p-3.5 rounded-xl border border-border/70 bg-secondary/30 flex items-start gap-3 text-xs text-muted-foreground">
        <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p>
          {t(
            "settings:infra.localFirstDesc",
            "O MeetStack opera em arquitetura Local-First. Quizzes, Nuvem de Palavras, Sorteios e Apresentações funcionam em rede local sem dependência obrigatória de internet externa.",
          )}
        </p>
      </div>

      {/* Service Details Sheet */}
      {selectedService && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          data-testid="infra-service-sheet"
        >
          <div className="w-full max-w-md bg-background border-l border-border h-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                {serviceIcon(selectedService.key)}
                <h3 className="text-base font-bold text-foreground">
                  {selectedService.name}
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedService(null)}
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">Estado</span>
                <span className="font-semibold">
                  {statusMeta(selectedService.status).label}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">Modo</span>
                <span>{modeLabel(selectedService.mode)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">Versão</span>
                <span className="font-mono">
                  {selectedService.version ?? "Em memória"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">Latência</span>
                <span className="font-mono">
                  {selectedService.latencyMs !== null
                    ? `${selectedService.latencyMs}ms`
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">
                  Última verificação
                </span>
                <span>
                  {formatRegionalDateTime(
                    selectedService.lastCheckedAt,
                    preferences,
                  )}
                </span>
              </div>
              {selectedService.details && (
                <div className="p-3 rounded-lg bg-muted/40 border border-border/60 text-muted-foreground">
                  {selectedService.details}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SecurityAdminPanel() {
  const { t } = useTranslation("settings");
  return (
    <div className="space-y-6" data-testid="settings-security-panel">
      <SettingsSection
        title={t("settings:security.title", "Segurança e governança")}
        description={t(
          "settings:security.desc",
          "Políticas ativas de proteção, isolamento por workspace e recuperação administrativa.",
        )}
        scope="SYSTEM"
      >
        <SettingsRow
          title={t(
            "settings:security.rbacTitle",
            "Controle de acesso administrativo (RBAC)",
          )}
          description={t(
            "settings:security.rbacDesc",
            "Operações administrativas exigem privilégios validados pelo servidor.",
          )}
        >
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 gap-1"
          >
            <Lock className="w-3 h-3" />
            <span>{t("settings:active", "Ativo")}</span>
          </Badge>
        </SettingsRow>
        <SettingsRow
          title={t(
            "settings:security.criticalTitle",
            "Proteção de módulos essenciais",
          )}
          description={t(
            "settings:security.criticalDesc",
            "Os módulos settings, feature_flags e auth são protegidos contra desativação acidental.",
          )}
        >
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
          >
            {t("settings:security.enforced", "Imposto")}
          </Badge>
        </SettingsRow>
        <SettingsRow
          title={t(
            "settings:security.workspaceIsolation",
            "Isolamento por Workspace",
          )}
          description={t(
            "settings:security.workspaceIsolationDesc",
            "Overrides de workspace não podem contornar bloqueios globais nem Kill Switches.",
          )}
        >
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
          >
            {t("settings:security.enforced", "Imposto")}
          </Badge>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}

interface CombinedAuditRow {
  id: string;
  timestamp: string;
  actorId: string;
  category: string;
  target: string;
  scope: string;
  action: string;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
  result: "success" | "failure";
}

export function AuditLogPanel() {
  const { t } = useTranslation("settings");
  const { preferences } = useUserPreferences();
  const [events, setEvents] = useState<CombinedAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedEvent, setSelectedEvent] = useState<CombinedAuditRow | null>(
    null,
  );

  useEffect(() => {
    setLoading(true);
    fetch("/api/settings/audit", { headers: ADMIN_HEADERS })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ events: CombinedAuditRow[] }>) : null,
      )
      .then((data) => {
        if (data) setEvents(data.events);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter(
      (ev) =>
        (categoryFilter === "ALL" || ev.category === categoryFilter) &&
        (!q ||
          ev.target.toLowerCase().includes(q) ||
          ev.action.toLowerCase().includes(q) ||
          ev.actorId.toLowerCase().includes(q) ||
          (ev.reason ?? "").toLowerCase().includes(q)),
    );
  }, [events, query, categoryFilter]);

  const actionLabel = (action: string) => {
    const labels: Record<string, string> = {
      WORKSPACE_SETTINGS_UPDATED: t(
        "settings:audit.actions.WORKSPACE_SETTINGS_UPDATED",
        "Configurações do workspace atualizadas",
      ),
      CREATED: t("settings:audit.actions.CREATED", "Configuração criada"),
      UPDATED: t("settings:audit.actions.UPDATED", "Configuração atualizada"),
      ENABLED: t("settings:audit.actions.ENABLED", "Funcionalidade ativada"),
      DISABLED: t(
        "settings:audit.actions.DISABLED",
        "Funcionalidade desativada",
      ),
      ROLLED_BACK: t(
        "settings:audit.actions.ROLLED_BACK",
        "Alteração revertida",
      ),
    };
    return labels[action] ?? action.replaceAll("_", " ").toLowerCase();
  };

  return (
    <div className="space-y-4" data-testid="settings-audit-panel">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              "settings:audit.search",
              "Filtrar por módulo, ação ou usuário...",
            )}
            className="pl-8 h-8 text-xs"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          aria-label={t("settings:audit.category", "Categoria")}
        >
          <option value="ALL">
            {t("settings:audit.allCategories", "Todas")}
          </option>
          <option value="modules">
            {t("settings:audit.modules", "Módulos")}
          </option>
          <option value="workspace">Workspace</option>
        </select>
        <Badge variant="outline" className="text-xs">
          {t("settings:audit.recordCount", {
            count: filtered.length,
            defaultValue: `${filtered.length} registros`,
          })}
        </Badge>
      </div>

      <Card className="border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            Carregando auditoria...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
            <History className="w-5 h-5 opacity-60" />
            <span>
              {t(
                "settings:audit.empty",
                "Nenhum evento de auditoria registrado.",
              )}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Data/Hora</th>
                  <th className="py-2.5 px-3 font-semibold">Usuário</th>
                  <th className="py-2.5 px-3 font-semibold">Categoria</th>
                  <th className="py-2.5 px-3 font-semibold">Alvo</th>
                  <th className="py-2.5 px-3 font-semibold">Ação</th>
                  <th className="py-2.5 px-3 font-semibold">Transição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.slice(0, 50).map((ev) => (
                  <tr
                    key={ev.id}
                    className="hover:bg-muted/20 cursor-pointer"
                    tabIndex={0}
                    onClick={() => setSelectedEvent(ev)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedEvent(ev);
                      }
                    }}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap text-muted-foreground">
                      {formatRegionalDateTime(ev.timestamp, preferences)}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{ev.actorId}</td>
                    <td className="py-2.5 px-3">{ev.category}</td>
                    <td className="py-2.5 px-3 font-mono">{ev.target}</td>
                    <td className="py-2.5 px-3 font-medium">
                      {actionLabel(ev.action)}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {ev.previousValue ? `${ev.previousValue} → ` : ""}
                      {ev.newValue ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <aside className="h-full w-full max-w-md space-y-5 overflow-y-auto border-l border-border bg-background p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold">
                  {actionLabel(selectedEvent.action)}
                </h3>
                <p className="text-xs font-mono text-muted-foreground">
                  {selectedEvent.id}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedEvent(null)}
                aria-label={t("common:close", "Fechar")}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-3 text-xs">
              <dt className="text-muted-foreground">Usuário</dt>
              <dd>{selectedEvent.actorId}</dd>
              <dt className="text-muted-foreground">Alvo</dt>
              <dd>{selectedEvent.target}</dd>
              <dt className="text-muted-foreground">Escopo</dt>
              <dd>{selectedEvent.scope}</dd>
              <dt className="text-muted-foreground">Anterior</dt>
              <dd>{selectedEvent.previousValue ?? "—"}</dd>
              <dt className="text-muted-foreground">Posterior</dt>
              <dd>{selectedEvent.newValue ?? "—"}</dd>
              <dt className="text-muted-foreground">Resultado</dt>
              <dd>{selectedEvent.result}</dd>
              <dt className="text-muted-foreground">Data e hora</dt>
              <dd>
                {formatRegionalDateTime(selectedEvent.timestamp, preferences)}
              </dd>
            </dl>
          </aside>
        </div>
      )}
    </div>
  );
}

export function AboutSystemPanel() {
  const { t } = useTranslation("settings");
  const [about, setAbout] = useState<SystemAbout | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/settings/about")
      .then((res) => (res.ok ? (res.json() as Promise<SystemAbout>) : null))
      .then((data) => {
        if (data) setAbout(data);
      })
      .catch(() => {});
  }, []);

  const handleCopyDiagnostics = async () => {
    if (!about) return;
    const sanitized = JSON.stringify(
      {
        name: about.name,
        version: about.version,
        environment: about.environment,
        mode: about.mode,
        uptimeSeconds: Math.round(about.uptime),
        nodeVersion: about.nodeVersion,
        architecture: about.architecture,
        platform: about.platform,
      },
      null,
      2,
    );
    await navigator.clipboard?.writeText(sanitized);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6" data-testid="settings-about-panel">
      <SettingsSection
        title={t("settings:about.title", "Sobre o MeetStack")}
        description={t(
          "settings:about.desc",
          "Informações técnicas da instalação atual e diagnóstico sanitizado.",
        )}
      >
        <SettingsRow title={t("settings:about.platform", "Plataforma")}>
          <span className="text-xs font-semibold">
            {about?.name ?? "MeetStack"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.version", "Versão")}>
          <span className="text-xs font-mono">
            v{about?.version ?? "0.1.0"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.mode", "Arquitetura")}>
          <span className="text-xs">
            {about?.mode ?? "Local-First Event OS"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.runtime", "Runtime")}>
          <span className="text-xs font-mono">
            {about
              ? `${about.nodeVersion} (${about.platform}/${about.architecture})`
              : "Node.js"}
          </span>
        </SettingsRow>
        <SettingsRow title={t("settings:about.licenses", "Licenças")}>
          <span className="text-xs text-muted-foreground">
            {about?.licenses.join(" • ") ?? "MIT"}
          </span>
        </SettingsRow>
      </SettingsSection>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleCopyDiagnostics()}
          className="gap-1.5 text-xs"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>
            {copied
              ? t("settings:about.copied", "Diagnóstico copiado")
              : t(
                  "settings:about.copyDiagnostics",
                  "Copiar diagnóstico sanitizado",
                )}
          </span>
        </Button>
      </div>
    </div>
  );
}
