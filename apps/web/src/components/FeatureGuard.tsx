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
import { EngagementAccess } from "@meetstack/module-live-interactions/access";
import type { PermissionKey } from "@meetstack/contracts";
import {
  AuthenticationGate,
  requestGlobalLogin,
} from "./AuthenticationGate.js";
import {
  Cloud,
  Gift,
  Presentation,
  Settings,
  Sparkles,
  Trophy,
} from "lucide-react";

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
      role="alert"
      data-testid="feature-unavailable-boundary"
      data-reason-code={reason}
    >
      <Card className="max-w-md w-full border border-border bg-card">
        <CardContent className="p-6 text-center space-y-4">
          <div
            className="w-14 h-14 rounded-2xl bg-muted/60 border border-border flex items-center justify-center mx-auto"
            aria-hidden="true"
          >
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
              autoFocus
              onClick={onNavigateHome}
              className="gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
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

export function ToolAccessBoundary({
  featureKey,
  permission,
  onBack,
  children,
}: {
  featureKey: string;
  permission: PermissionKey;
  onBack?: () => void;
  children: React.ReactNode;
}) {
  const { decision, loading } = useFeatureAccess(featureKey);
  if (loading) return null;
  if (decision?.requiresLogin === false) return <>{children}</>;
  return (
    <EngagementAccess
      permission={permission}
      loginGate={
        <AuthenticationGate
          title={TOOL_ACCESS_METADATA[featureKey]?.title ?? featureKey}
          description={
            TOOL_ACCESS_METADATA[featureKey]?.description ??
            "Entre na sua conta para continuar."
          }
          icon={TOOL_ACCESS_METADATA[featureKey]?.icon ?? Lock}
          onLogin={() => requestGlobalLogin(window.location.pathname)}
          onBack={onBack}
        />
      }
    >
      {children}
    </EngagementAccess>
  );
}

const TOOL_ACCESS_METADATA: Record<
  string,
  { title: string; description: string; icon: typeof Lock }
> = {
  presentations: {
    title: "Apresentações ao vivo",
    description:
      "Entre na sua conta para criar, gerenciar e controlar suas apresentações em tempo real.",
    icon: Presentation,
  },
  draws: {
    title: "Sorteios ao vivo",
    description:
      "Entre na sua conta para criar sorteios, gerenciar participantes e revelar os ganhadores.",
    icon: Gift,
  },
  interactions: {
    title: "Quiz ao vivo",
    description:
      "Entre na sua conta para criar quizzes e experiências interativas para sua audiência.",
    icon: Sparkles,
  },
  mascot_racer: {
    title: "Mascot Racer",
    description:
      "Entre na sua conta para organizar corridas gamificadas e gerenciar participantes.",
    icon: Trophy,
  },
  settings: {
    title: "Configurações",
    description:
      "Entre na sua conta para gerenciar as configurações e preferências do seu ambiente.",
    icon: Settings,
  },
  word_cloud: {
    title: "Nuvem de palavras",
    description:
      "Entre na sua conta para coletar e visualizar as contribuições da sua audiência.",
    icon: Cloud,
  },
};
