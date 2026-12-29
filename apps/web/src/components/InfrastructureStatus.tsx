import { useEffect, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Server,
  Database,
  HardDrive,
  Wifi,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { Badge, Button } from "@meetstack/ui";
import { createSerializedPoller } from "@meetstack/realtime";

interface HealthData {
  status: "ok" | "degraded" | "unhealthy";
  service: string;
  version: string;
  database: "healthy" | "unhealthy" | "disabled";
  redis: "healthy" | "unhealthy" | "disabled";
  storage: "healthy" | "unhealthy" | "disabled";
  uptime: number;
  timestamp: string;
}

export function InfrastructureStatus() {
  const { t } = useTranslation("common");
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const poller = createSerializedPoller(
      async (signal) => {
        try {
          const res = await fetch("/health", { signal }).catch(() =>
            fetch("http://127.0.0.1:3002/health", { signal }),
          );
          if (signal.aborted) return;
          if (res.ok) {
            const data = (await res.json()) as HealthData;
            if (!signal.aborted) setHealth(data);
          } else {
            setHealth(null);
          }
        } catch (err) {
          if (
            err &&
            typeof err === "object" &&
            (err as { name?: unknown }).name === "AbortError"
          ) {
            return;
          }
          if (!signal.aborted) setHealth(null);
        } finally {
          if (!signal.aborted) setLoading(false);
        }
      },
      { intervalMs: 10000, maxBackoffMs: 60000 },
    );

    poller.start();
    return () => {
      poller.stop();
    };
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isHealthy = health?.status === "ok";
  const isDegraded = health?.status === "degraded";

  return (
    <div className="relative" ref={dropdownRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="h-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-card hover:bg-accent border border-border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
        aria-expanded={isOpen}
        aria-haspopup="true"
        title={t("checkHealth", "Verificar integridade da infraestrutura")}
      >
        <span className="relative flex h-2 w-2">
          {loading ? (
            <span className="animate-pulse bg-slate-400 inline-flex h-full w-full rounded-full" />
          ) : isHealthy ? (
            <>
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </>
          ) : isDegraded ? (
            <>
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </>
          ) : (
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
          )}
        </span>

        <span className="text-xs text-foreground font-medium hidden sm:inline">
          {loading
            ? t("infraChecking", "Verificando...")
            : isHealthy
              ? t("infraActive", "Infraestrutura Ativa")
              : isDegraded
                ? t("infraDegraded", "Serviços Degradados")
                : t("infraOffline", "API Desconectada")}
        </span>

        <Badge
          variant={
            isHealthy ? "success" : isDegraded ? "warning" : "destructive"
          }
          className="text-[10px] py-0 px-1.5 hidden md:inline-flex"
        >
          {loading
            ? "..."
            : isHealthy
              ? t("localFirst", "Local-First")
              : t("error", "Atenção")}
        </Badge>
      </Button>

      {/* Popover Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 p-4 rounded-xl border border-border bg-card shadow-xl z-50 text-xs animate-in fade-in-0 zoom-in-95">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <span className="font-semibold text-foreground">
                {t("infraTitle", "Estado dos Serviços")}
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground font-mono">
              v{health?.version ?? "0.1.0"}
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            {/* Backend API */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Server className="w-3.5 h-3.5" />
                <span>Backend Fastify</span>
              </div>
              <span className="flex items-center gap-1 font-medium text-emerald-400">
                {health ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    {t("online", "Online")}
                  </>
                ) : (
                  <span className="text-rose-400 flex items-center gap-1">
                    <XCircle className="w-3 h-3" />
                    {t("offline", "Offline")}
                  </span>
                )}
              </span>
            </div>

            {/* PostgreSQL */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Database className="w-3.5 h-3.5" />
                <span>PostgreSQL 16</span>
              </div>
              <span className="flex items-center gap-1 font-medium">
                {health?.database === "healthy" ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {t("healthy", "Ativo")}
                  </span>
                ) : (
                  <span className="text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {t("unhealthy", "Indisponível")}
                  </span>
                )}
              </span>
            </div>

            {/* Redis */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Activity className="w-3.5 h-3.5" />
                <span>Redis 7 (Coordenação)</span>
              </div>
              <span className="flex items-center gap-1 font-medium">
                {health?.redis === "healthy" ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {t("healthy", "Ativo")}
                  </span>
                ) : (
                  <span className="text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {t("unhealthy", "Indisponível")}
                  </span>
                )}
              </span>
            </div>

            {/* Object Storage */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-muted-foreground">
                <HardDrive className="w-3.5 h-3.5" />
                <span>Object Storage (RustFS)</span>
              </div>
              <span className="flex items-center gap-1 font-medium">
                {health?.storage === "healthy" ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {t("healthy", "Ativo")}
                  </span>
                ) : (
                  <span className="text-slate-400 flex items-center gap-1">
                    {t("disabled", "Desativado")}
                  </span>
                )}
              </span>
            </div>

            {/* Network mode */}
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Wifi className="w-3.5 h-3.5" />
                <span>{t("services", "Conectividade")}</span>
              </div>
              <Badge
                variant="outline"
                className="text-[10px] py-0 px-1.5 font-normal"
              >
                {t("localFirst", "Local-First")}
              </Badge>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default InfrastructureStatus;
