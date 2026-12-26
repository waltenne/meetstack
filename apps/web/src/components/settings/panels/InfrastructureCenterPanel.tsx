import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  HardDrive,
  Info,
  RefreshCw,
  Server,
  ShieldCheck,
  WifiOff,
  X,
} from "lucide-react";
import { Badge, Button, Card, Switch, cn, Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@meetstack/ui";
import type {
  InfrastructureReport,
  InfrastructureServiceItem,
  InfrastructureServiceState,
} from "@meetstack/contracts";
import { useUserPreferences } from "../../../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../../../lib/regional-format.js";
import { formatUptime } from "./shared.js";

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
    if (!selectedService) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedService(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedService]);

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
      case "disabled":
      case "not_configured":
        return {
          label: t("settings:infra.states.disabled", "Desativado"),
          badge: "bg-muted text-muted-foreground border-border",
          icon: <WifiOff className="w-3.5 h-3.5 text-muted-foreground" />,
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
      <div>
        <h2 className="text-xl font-semibold text-foreground">
          {t("settings:systemInformation.title", "Informações do sistema")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "settings:systemInformation.description",
            "Acompanhe a infraestrutura, a versão e o estado operacional da sua instalação.",
          )}
        </p>
      </div>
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
          <Table className="w-full text-left text-xs">
            <TableHeader className="bg-muted/40 border-b border-border text-muted-foreground">
              <TableRow>
                <TableHead className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colService", "Serviço")}
                </TableHead>
                <TableHead className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colCategory", "Categoria")}
                </TableHead>
                <TableHead className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colStatus", "Estado")}
                </TableHead>
                <TableHead className="py-2.5 px-4 font-semibold">
                  {t("settings:infra.colLatency", "Latência")}
                </TableHead>
                <TableHead className="py-2.5 px-4 font-semibold text-right">
                  {t("settings:infra.colMode", "Modo")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border/60">
              {(report?.services ?? []).map((svc) => {
                const meta = statusMeta(svc.status);
                return (
                  <TableRow
                    key={svc.key}
                    tabIndex={0}
                    role="button"
                    onClick={() => setSelectedService(svc)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedService(svc);
                      }
                    }}
                    data-testid={`infra-service-row-${svc.key}`}
                    className="hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer transition-colors"
                  >
                    <TableCell className="py-3 px-4">
                      <div className="flex items-center gap-2.5 font-medium text-foreground">
                        {serviceIcon(svc.key)}
                        <span>{svc.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 px-4 text-muted-foreground">
                      {svc.category}
                    </TableCell>
                    <TableCell className="py-3 px-4">
                      <Badge
                        variant="outline"
                        className={cn("gap-1 text-[11px]", meta.badge)}
                      >
                        {meta.icon}
                        <span>{meta.label}</span>
                      </Badge>
                    </TableCell>
                    <TableCell className="py-3 px-4 font-mono text-muted-foreground">
                      {svc.latencyMs !== null ? `${svc.latencyMs}ms` : "—"}
                    </TableCell>
                    <TableCell className="py-3 px-4 text-right font-mono text-muted-foreground">
                      {modeLabel(svc.mode)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="infra-service-sheet-title"
          data-testid="infra-service-sheet"
        >
          <div className="w-full max-w-md bg-background border-l border-border h-full overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                {serviceIcon(selectedService.key)}
                <h3
                  id="infra-service-sheet-title"
                  className="text-base font-bold text-foreground"
                >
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
