import { WifiOff, ServerCrash, RefreshCw, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  classifyLocalAvailability,
  type LocalAvailabilityState,
} from "../lib/connectivity-state.js";
import type { AuthBootstrapStatus } from "../lib/auth-bootstrap.js";

export interface LocalAvailabilityBannerProps {
  browserOnline: boolean;
  localServerReachable: boolean;
  authStatus: AuthBootstrapStatus;
  reconnecting?: boolean;
  apiErrorDetail?: string;
}

const BANNER_META: Partial<
  Record<
    LocalAvailabilityState,
    { icon: typeof WifiOff; defaultMessage: string; tone: string }
  >
> = {
  offline_external_lan_available: {
    icon: WifiOff,
    defaultMessage:
      "Internet externa indisponível — servidor local (LAN) ativo e operando normalmente.",
    tone: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300",
  },
  server_unavailable: {
    icon: ServerCrash,
    defaultMessage: "Servidor local indisponível. Tentando reconectar...",
    tone: "bg-destructive/10 border-destructive/30 text-destructive",
  },
  reconnecting: {
    icon: RefreshCw,
    defaultMessage: "Reconectando ao servidor local...",
    tone: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300",
  },
  session_expired: {
    icon: ShieldAlert,
    defaultMessage: "Sua sessão expirou. Faça login novamente para continuar.",
    tone: "bg-destructive/10 border-destructive/30 text-destructive",
  },
};

/**
 * Accessible, non-intrusive availability banner that preserves Local-First
 * semantics and Wave 2D visual identity.
 */
export function LocalAvailabilityBanner(props: LocalAvailabilityBannerProps) {
  const { t } = useTranslation("common");
  const snapshot = classifyLocalAvailability(props);
  const meta = BANNER_META[snapshot.state];
  if (!meta) return null;

  const Icon = meta.icon;
  return (
    <div
      role="status"
      aria-live="polite"
      data-availability-state={snapshot.state}
      className={`w-full px-4 py-2 border-b text-xs font-medium flex items-center justify-center gap-2 ${meta.tone}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{t(`connectivity.${snapshot.state}`, meta.defaultMessage)}</span>
    </div>
  );
}
