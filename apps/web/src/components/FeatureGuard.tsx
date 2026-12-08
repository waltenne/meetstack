import React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Lock,
  ShieldAlert,
  Wrench,
  ArrowLeft,
} from "lucide-react";
import { Button, Card, CardContent } from "@meetstack/ui";
import type { FeatureDecision } from "@meetstack/contracts";
import { useFeatureAccess } from "../context/CapabilitiesContext.js";

interface FeatureGuardProps {
  featureKey: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function FeatureGuard({
  featureKey,
  children,
  fallback = null,
}: FeatureGuardProps) {
  const { allowed, loading } = useFeatureAccess(featureKey);
  if (loading) return null;
  if (!allowed) return <>{fallback}</>;
  return <>{children}</>;
}

interface RouteFeatureBoundaryProps {
  featureKey: string;
  children: React.ReactNode;
  onNavigateHome?: () => void;
}

function UnavailableFeatureView({
  decision,
  onNavigateHome,
}: {
  decision?: FeatureDecision;
  onNavigateHome?: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const reason = decision?.reasonCode ?? "FEATURE_DISABLED";

  let icon = <ShieldAlert className="w-8 h-8 text-muted-foreground" />;
  let title = t("settings:modules.unavailableTitle", "Módulo indisponível");
  let description = t(
    "settings:modules.unavailableDesc",
    "Este recurso está desativado no momento pela administração do sistema.",
  );

  if (reason === "FEATURE_MAINTENANCE") {
    icon = <Wrench className="w-8 h-8 text-amber-500" />;
    title = t("settings:modules.maintenanceTitle", "Módulo em manutenção");
    description =
      decision?.maintenanceMessage ??
      t(
        "settings:modules.maintenanceDesc",
        "Este recurso está passando por manutenção programada. Tente novamente mais tarde.",
      );
  } else if (reason === "FEATURE_INTERNAL_ONLY") {
    icon = <Lock className="w-8 h-8 text-sky-500" />;
    title = t(
      "settings:modules.internalTitle",
      "Acesso restrito a testes internos",
    );
    description = t(
      "settings:modules.internalDesc",
      "Esta funcionalidade está habilitada apenas para testadores internos autorizados.",
    );
  } else if (reason === "FEATURE_KILL_SWITCH_ACTIVE") {
    icon = <AlertTriangle className="w-8 h-8 text-rose-500" />;
    title = t(
      "settings:modules.killSwitchTitle",
      "Recurso temporariamente suspenso",
    );
    description = t(
      "settings:modules.killSwitchDesc",
      "Um bloqueio emergencial foi ativado para este módulo.",
    );
  }

  return (
    <div
      className="min-h-[60vh] flex items-center justify-center p-6"
      data-testid="feature-unavailable-boundary"
      data-reason-code={reason}
    >
      <Card className="max-w-md w-full border border-border bg-card">
        <CardContent className="p-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-muted/60 border border-border flex items-center justify-center mx-auto">
            {icon}
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {description}
            </p>
            {decision?.blockedByKey && (
              <p className="text-[11px] font-mono text-muted-foreground/80">
                {t("settings:modules.blockedBy", "Dependência bloqueada")}:{" "}
                {decision.blockedByKey}
              </p>
            )}
          </div>
          {onNavigateHome && (
            <Button
              variant="outline"
              size="sm"
              onClick={onNavigateHome}
              className="gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {t("settings:modules.backToCatalog", "Voltar ao Catálogo")}
              </span>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function RouteFeatureBoundary({
  featureKey,
  children,
  onNavigateHome,
}: RouteFeatureBoundaryProps) {
  const { allowed, loading, decision } = useFeatureAccess(featureKey);

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-xs text-muted-foreground">
        Verificando disponibilidade do módulo...
      </div>
    );
  }

  if (!allowed) {
    return (
      <UnavailableFeatureView
        decision={decision}
        onNavigateHome={onNavigateHome}
      />
    );
  }

  return <>{children}</>;
}
