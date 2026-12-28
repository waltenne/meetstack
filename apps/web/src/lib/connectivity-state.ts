import type { AuthBootstrapStatus } from "./auth-bootstrap.js";

export type LocalAvailabilityState =
  | "online_local"
  | "offline_external_lan_available"
  | "server_unavailable"
  | "reconnecting"
  | "unauthenticated"
  | "session_expired"
  | "api_error";

export interface ConnectivitySnapshot {
  state: LocalAvailabilityState;
  browserOnline: boolean;
  localServerReachable: boolean;
  authStatus: AuthBootstrapStatus;
  detail?: string;
}

/**
 * Classifies connectivity and availability while preserving Local-First semantics:
 * - If external internet is offline (`navigator.onLine === false`) but the local
 *   LAN server is reachable, reports `offline_external_lan_available` instead of
 *   blocking the user.
 */
export function classifyLocalAvailability(input: {
  browserOnline: boolean;
  localServerReachable: boolean;
  reconnecting?: boolean;
  authStatus: AuthBootstrapStatus;
  apiErrorDetail?: string;
}): ConnectivitySnapshot {
  const {
    browserOnline,
    localServerReachable,
    reconnecting = false,
    authStatus,
    apiErrorDetail,
  } = input;

  if (reconnecting) {
    return {
      state: "reconnecting",
      browserOnline,
      localServerReachable,
      authStatus,
    };
  }

  if (!localServerReachable || authStatus === "server_unavailable") {
    return {
      state: "server_unavailable",
      browserOnline,
      localServerReachable: false,
      authStatus,
      detail: apiErrorDetail,
    };
  }

  if (authStatus === "session_expired") {
    return {
      state: "session_expired",
      browserOnline,
      localServerReachable,
      authStatus,
      detail: apiErrorDetail,
    };
  }

  if (authStatus === "unauthenticated") {
    return {
      state: "unauthenticated",
      browserOnline,
      localServerReachable,
      authStatus,
    };
  }

  if (apiErrorDetail) {
    return {
      state: "api_error",
      browserOnline,
      localServerReachable,
      authStatus,
      detail: apiErrorDetail,
    };
  }

  if (!browserOnline && localServerReachable) {
    return {
      state: "offline_external_lan_available",
      browserOnline,
      localServerReachable,
      authStatus,
    };
  }

  return {
    state: "online_local",
    browserOnline,
    localServerReachable,
    authStatus,
  };
}

export interface ConnectivityStabilizer {
  /**
   * Filters transient `reconnecting` / `server_unavailable` oscillations using
   * hysteresis so `aria-live` announcements do not flap during brief blips.
   * Recovery to `online_local` and critical `session_expired` transitions apply immediately.
   */
  update: (
    next: LocalAvailabilityState,
    nowMs?: number,
  ) => LocalAvailabilityState;
  reset: (initial?: LocalAvailabilityState) => void;
  current: () => LocalAvailabilityState;
}

export function createConnectivityStabilizer(
  degradedHysteresisMs = 500,
  initial: LocalAvailabilityState = "online_local",
): ConnectivityStabilizer {
  let stable: LocalAvailabilityState = initial;
  let pending: LocalAvailabilityState | null = null;
  let pendingSinceMs = 0;

  return {
    update(
      next: LocalAvailabilityState,
      nowMs = Date.now(),
    ): LocalAvailabilityState {
      if (next === stable) {
        pending = null;
        return stable;
      }

      // Immediate transitions: recovery to healthy or explicit session expiry.
      if (
        next === "online_local" ||
        next === "offline_external_lan_available" ||
        next === "session_expired"
      ) {
        stable = next;
        pending = null;
        return stable;
      }

      // Hysteresis for transient degraded states (reconnecting / server_unavailable).
      if (pending !== next) {
        pending = next;
        pendingSinceMs = nowMs;
        return stable;
      }

      if (nowMs - pendingSinceMs >= degradedHysteresisMs) {
        stable = next;
        pending = null;
      }
      return stable;
    },
    reset(nextInitial: LocalAvailabilityState = "online_local"): void {
      stable = nextInitial;
      pending = null;
      pendingSinceMs = 0;
    },
    current(): LocalAvailabilityState {
      return stable;
    },
  };
}
