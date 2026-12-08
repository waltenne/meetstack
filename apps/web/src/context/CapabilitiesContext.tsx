import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { FeatureDecision, UserCapabilities } from "@meetstack/contracts";

interface CapabilitiesContextValue {
  capabilities: UserCapabilities | null;
  loading: boolean;
  error: string | null;
  refreshCapabilities: () => Promise<void>;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshCapabilities = useCallback(async () => {
    try {
      const res = await fetch("/api/me/capabilities", {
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
  }, [refreshCapabilities]);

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
