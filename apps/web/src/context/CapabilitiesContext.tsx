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

  const refreshAuth = useCallback(async () => {
    setAuthLoading(true);
    setPermissionsStatus("loading");
    setPermissionsError(null);
    try {
      const authResult = await resolveAuthSession({ force: true });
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
      const res = await fetch("/api/me/capabilities", {
        credentials: "include",
        headers: {
          "x-workspace-id": "default",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as UserCapabilities;
      setCapabilities(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load capabilities",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCapabilities();
    void refreshAuth();
  }, [refreshCapabilities, refreshAuth]);

  useEffect(() => {
    const onAuthChanged = () => {
      void refreshAuth();
      void refreshCapabilities();
    };
    window.addEventListener("meetstack:auth-changed", onAuthChanged);
    window.addEventListener("meetstack:auth-session-changed", onAuthChanged);
    return () => {
      window.removeEventListener("meetstack:auth-changed", onAuthChanged);
      window.removeEventListener(
        "meetstack:auth-session-changed",
        onAuthChanged,
      );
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

  const value = useMemo(
    () => ({
      capabilities,
      authUser,
      authRoles,
      authPermissions,
      authLoading,
      permissionsStatus,
      permissionsError,
      loading,
      error,
      refreshCapabilities,
      refreshAuth,
      hasPermission,
      hasAnyPermission,
      getDecision,
      isAllowed,
      isVisibleInNav,
    }),
    [
      capabilities,
      authUser,
      authRoles,
      authPermissions,
      authLoading,
      permissionsStatus,
      permissionsError,
      loading,
      error,
      refreshCapabilities,
      refreshAuth,
      hasPermission,
      hasAnyPermission,
      getDecision,
      isAllowed,
      isVisibleInNav,
    ],
  );

  return (
    <CapabilitiesContext.Provider value={value}>
      {children}
    </CapabilitiesContext.Provider>
  );
}

export function useCapabilities(): CapabilitiesContextValue {
  const ctx = useContext(CapabilitiesContext);
  if (!ctx) {
    throw new Error("useCapabilities must be used within CapabilitiesProvider");
  }
  return ctx;
}

export function useFeatureAccess(featureKey: string) {
  const { loading, getDecision, isAllowed, isVisibleInNav } = useCapabilities();
  const decision = getDecision(featureKey);
  return {
    loading,
    decision,
    allowed: isAllowed(featureKey, true),
    visibleInNavigation: isVisibleInNav(featureKey, true),
  };
}
