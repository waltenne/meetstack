import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  EffectivePermissions,
  FeatureDecision,
  PermissionKey,
  PublicUser,
  UserCapabilities,
} from "@meetstack/contracts";
import { setStudioCsrf } from "@meetstack/ui";
import {
  invalidateAuthSession,
  resolveAuthSession,
  type AuthBootstrapStatus,
} from "../lib/auth-bootstrap.js";

interface CapabilitiesContextValue {
  capabilities: UserCapabilities | null;
  authUser: PublicUser | null;
  authRoles: EffectivePermissions["roles"];
  authPermissions: PermissionKey[];
  authLoading: boolean;
  permissionsStatus:
    "loading" | "ready" | "unauthorized" | "forbidden" | "unavailable";
  permissionsError: string | null;
  loading: boolean;
  error: string | null;
  refreshCapabilities: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  hasPermission: (permission: PermissionKey) => boolean;
  hasAnyPermission: (permissions: readonly PermissionKey[]) => boolean;
  getDecision: (featureKey: string) => FeatureDecision | undefined;
  isAllowed: (featureKey: string, fallback?: boolean) => boolean;
  isVisibleInNav: (featureKey: string, fallback?: boolean) => boolean;
}

export interface AuthSessionContextValue {
  authUser: PublicUser | null;
  authRoles: EffectivePermissions["roles"];
  authPermissions: PermissionKey[];
  authLoading: boolean;
  permissionsStatus:
    "loading" | "ready" | "unauthorized" | "forbidden" | "unavailable";
  permissionsError: string | null;
  refreshAuth: () => Promise<void>;
  hasPermission: (permission: PermissionKey) => boolean;
  hasAnyPermission: (permissions: readonly PermissionKey[]) => boolean;
}

export interface FeatureCapabilitiesContextValue {
  capabilities: UserCapabilities | null;
  loading: boolean;
  error: string | null;
  refreshCapabilities: () => Promise<void>;
  getDecision: (featureKey: string) => FeatureDecision | undefined;
  isAllowed: (featureKey: string, fallback?: boolean) => boolean;
  isVisibleInNav: (featureKey: string, fallback?: boolean) => boolean;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);
const FeatureCapabilitiesContext =
  createContext<FeatureCapabilitiesContextValue | null>(null);
const CapabilitiesContext = createContext<CapabilitiesContextValue | null>(
  null,
);

export function CapabilitiesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [capabilities, setCapabilities] = useState<UserCapabilities | null>(
    null,
  );
  const [authUser, setAuthUser] = useState<PublicUser | null>(null);
  const [authRoles, setAuthRoles] = useState<EffectivePermissions["roles"]>([]);
  const [authPermissions, setAuthPermissions] = useState<PermissionKey[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [permissionsStatus, setPermissionsStatus] = useState<
    "loading" | "ready" | "unauthorized" | "forbidden" | "unavailable"
  >("loading");
  const [permissionsError, setPermissionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAuth = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force ?? true;
    setAuthLoading(true);
    setPermissionsStatus("loading");
    setPermissionsError(null);
    try {
      const authResult = await resolveAuthSession({ force });
      const authStatus: AuthBootstrapStatus = authResult.status;
      if (authStatus === "authenticated" && authResult.user) {
        if (typeof authResult.csrfToken === "string") {
          setStudioCsrf(authResult.csrfToken);
        }
        setAuthUser(authResult.user);

        // Gate dependent authenticated permissions call until /api/auth/me confirms session
        const permsRes = await fetch("/api/auth/me/permissions", {
          credentials: "include",
        });
        if (permsRes.ok) {
          const permsData = (await permsRes.json()) as EffectivePermissions;
          setAuthRoles(permsData.roles ?? []);
          setAuthPermissions(permsData.permissions ?? []);
          setPermissionsStatus("ready");
          setPermissionsError(null);
        } else {
          setAuthRoles([]);
          setAuthPermissions([]);
          if (permsRes.status === 401) {
            setPermissionsStatus("unauthorized");
            setPermissionsError("UNAUTHORIZED");
          } else if (permsRes.status === 403) {
            setPermissionsStatus("forbidden");
            setPermissionsError("FORBIDDEN");
          } else {
            setPermissionsStatus("unavailable");
            setPermissionsError(`HTTP ${permsRes.status}`);
          }
        }
      } else {
        setAuthUser(null);
        setAuthRoles([]);
        setAuthPermissions([]);
        if (
          authStatus === "unauthenticated" ||
          authStatus === "session_expired"
        ) {
          setPermissionsStatus("unauthorized");
          setPermissionsError(authResult.error ?? "UNAUTHORIZED");
        } else {
          setPermissionsStatus("unavailable");
          setPermissionsError(authResult.error ?? "UNAVAILABLE");
        }
      }
    } catch (err) {
      setAuthUser(null);
      setAuthRoles([]);
      setAuthPermissions([]);
      setPermissionsStatus("unavailable");
      setPermissionsError(
        err instanceof Error ? err.message : "Failed to load permissions",
      );
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshCapabilities = useCallback(async () => {
    try {
      const authResult = await resolveAuthSession({ force: false });
      if (authResult.status === "server_unavailable") {
        setError(authResult.error ?? "SERVER_UNAVAILABLE");
        return;
      }
      const res = await fetch("/api/me/capabilities", {
        credentials: "include",
        headers: {
          "x-workspace-id": "default",
        },
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setCapabilities(null);
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as UserCapabilities;
      setCapabilities(data);
      setError(null);
    } catch (err) {
      setCapabilities(null);
      setError(
        err instanceof Error ? err.message : "Failed to load capabilities",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth({ force: false });
    void refreshCapabilities();
  }, [refreshCapabilities, refreshAuth]);

  useEffect(() => {
    const onAuthChanged = () => {
      invalidateAuthSession();
      void refreshAuth({ force: true });
      void refreshCapabilities();
    };
    const onOnline = () => {
      invalidateAuthSession();
      void refreshAuth({ force: true });
      void refreshCapabilities();
    };
    window.addEventListener("meetstack:auth-changed", onAuthChanged);
    window.addEventListener("meetstack:auth-session-changed", onAuthChanged);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("meetstack:auth-changed", onAuthChanged);
      window.removeEventListener(
        "meetstack:auth-session-changed",
        onAuthChanged,
      );
      window.removeEventListener("online", onOnline);
    };
  }, [refreshAuth, refreshCapabilities]);

  const hasPermission = useCallback(
    (permission: PermissionKey) => authPermissions.includes(permission),
    [authPermissions],
  );

  const hasAnyPermission = useCallback(
    (permissions: readonly PermissionKey[]) =>
      permissions.some((p) => authPermissions.includes(p)),
    [authPermissions],
  );

  const getDecision = useCallback(
    (featureKey: string) => capabilities?.features[featureKey],
    [capabilities],
  );

  const isAllowed = useCallback(
    (featureKey: string, fallback = true) => {
      if (!capabilities) return fallback;
      const decision = capabilities.features[featureKey];
      return decision ? decision.allowed : fallback;
    },
    [capabilities],
  );

  const isVisibleInNav = useCallback(
    (featureKey: string, fallback = true) => {
      if (!capabilities) return fallback;
      const decision = capabilities.features[featureKey];
      return decision ? decision.visibleInNavigation : fallback;
    },
    [capabilities],
  );

  const authSessionValue = useMemo<AuthSessionContextValue>(
    () => ({
      authUser,
      authRoles,
      authPermissions,
      authLoading,
      permissionsStatus,
      permissionsError,
      refreshAuth,
      hasPermission,
      hasAnyPermission,
    }),
    [
      authUser,
      authRoles,
      authPermissions,
      authLoading,
      permissionsStatus,
      permissionsError,
      refreshAuth,
      hasPermission,
      hasAnyPermission,
    ],
  );

  const featureCapabilitiesValue = useMemo<FeatureCapabilitiesContextValue>(
    () => ({
      capabilities,
      loading,
      error,
      refreshCapabilities,
      getDecision,
      isAllowed,
      isVisibleInNav,
    }),
    [
      capabilities,
      loading,
      error,
      refreshCapabilities,
      getDecision,
      isAllowed,
      isVisibleInNav,
    ],
  );

  const value = useMemo(
    () => ({
      ...featureCapabilitiesValue,
      ...authSessionValue,
    }),
    [featureCapabilitiesValue, authSessionValue],
  );

  return (
    <AuthSessionContext.Provider value={authSessionValue}>
      <FeatureCapabilitiesContext.Provider value={featureCapabilitiesValue}>
        <CapabilitiesContext.Provider value={value}>
          {children}
        </CapabilitiesContext.Provider>
      </FeatureCapabilitiesContext.Provider>
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error("useAuthSession must be used within CapabilitiesProvider");
  }
  return ctx;
}

export function useFeatureCapabilities(): FeatureCapabilitiesContextValue {
  const ctx = useContext(FeatureCapabilitiesContext);
  if (!ctx) {
    throw new Error(
      "useFeatureCapabilities must be used within CapabilitiesProvider",
    );
  }
  return ctx;
}

export function useCapabilities(): CapabilitiesContextValue {
  const ctx = useContext(CapabilitiesContext);
  if (!ctx) {
    throw new Error("useCapabilities must be used within CapabilitiesProvider");
  }
  return ctx;
}

export function useFeatureAccess(featureKey: string) {
  const { loading, getDecision, isAllowed, isVisibleInNav } =
    useFeatureCapabilities();
  const decision = getDecision(featureKey);
  return {
    loading,
    decision,
    allowed: isAllowed(featureKey, true),
    visibleInNavigation: isVisibleInNav(featureKey, true),
  };
}
