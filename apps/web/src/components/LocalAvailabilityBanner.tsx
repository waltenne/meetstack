import { useEffect, useRef, useState } from "react";
import { WifiOff, ServerCrash, RefreshCw, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  classifyLocalAvailability,
  createConnectivityStabilizer,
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

const DEGRADED_HYSTERESIS_MS = 500;

/**
 * Accessible, non-intrusive availability banner that preserves Local-First
 * semantics, Wave 2D visual identity, and anti-flap aria-live hysteresis.
 */
export function LocalAvailabilityBanner(props: LocalAvailabilityBannerProps) {
  const { t } = useTranslation("common");
  const snapshot = classifyLocalAvailability(props);
  const stabilizerRef = useRef(
    createConnectivityStabilizer(DEGRADED_HYSTERESIS_MS, snapshot.state),
  );
  const [displayState, setDisplayState] = useState<LocalAvailabilityState>(
    snapshot.state,
  );

  useEffect(() => {
    const next = stabilizerRef.current.update(snapshot.state, Date.now());
    setDisplayState(next);
    if (next === snapshot.state) return;

    const timer = window.setTimeout(() => {
      setDisplayState(
        stabilizerRef.current.update(snapshot.state, Date.now()),
      );
    }, DEGRADED_HYSTERESIS_MS);
    return () => window.clearTimeout(timer);
  }, [snapshot.state]);

  const meta = BANNER_META[displayState];
  if (!meta) return null;

  const Icon = meta.icon;
  return (
    <div
      role="status"
      aria-live="polite"
      data-availability-state={displayState}
      className={`w-full px-4 py-2 border-b text-xs font-medium flex items-center justify-center gap-2 ${meta.tone}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{t(`connectivity.${displayState}`, meta.defaultMessage)}</span>
    </div>
  );
}
