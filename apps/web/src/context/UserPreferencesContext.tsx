import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  UpdateUserPreferencesInput,
  UserPreferences,
} from "@meetstack/contracts";
import { useTheme } from "./ThemeContext.js";
import { setLanguage } from "../i18n/index.js";

const STORAGE_KEY = "meetstack_user_prefs";

const DEFAULT_PREFERENCES: UserPreferences = {
  defaultRoute: "catalog",
  sidebarBehavior: "adaptive",
  confirmDestructiveActions: true,
  theme: "dark",
  density: "comfortable",
  motion: "system",
  language: "pt-BR",
  timezone: "America/Sao_Paulo",
  dateFormat: "DD/MM/YYYY",
  timeFormat: "24h",
  highContrast: false,
  textScale: "md",
  soundEffects: true,
  presentationBetaImportModes: false,
  presentationEnabledFormats: {
    pdf: true,
    pptx: true,
    markdown: true,
  },
  updatedAt: new Date().toISOString(),
};

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface UserPreferencesContextValue {
  preferences: UserPreferences;
  saveStatus: SaveStatus;
  loading: boolean;
  updatePreferences: (patch: UpdateUserPreferencesInput) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

const UserPreferencesContext =
  createContext<UserPreferencesContextValue | null>(null);

function loadLocalPreferences(): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyTheme = localStorage.getItem("meetstack_theme");
      const legacyLanguage = localStorage.getItem("meetstack_language");
      return {
        ...DEFAULT_PREFERENCES,
        theme:
          legacyTheme === "light" ||
          legacyTheme === "dark" ||
          legacyTheme === "system"
            ? legacyTheme
            : DEFAULT_PREFERENCES.theme,
        language:
          legacyLanguage === "pt-BR" || legacyLanguage === "en"
            ? legacyLanguage
            : DEFAULT_PREFERENCES.language,
      };
    }
    return {
      ...DEFAULT_PREFERENCES,
      ...(JSON.parse(raw) as Partial<UserPreferences>),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function UserPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setTheme } = useTheme();
  const [preferences, setPreferences] =
    useState<UserPreferences>(loadLocalPreferences);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const requestSeqRef = useRef(0);
  const preferencesRef = useRef(preferences);

  // Apply DOM attributes & sync theme/i18n whenever preferences change
  useEffect(() => {
    preferencesRef.current = preferences;
    const root = document.documentElement;
    root.dataset.density = preferences.density;
    root.dataset.contrast = preferences.highContrast ? "high" : "normal";
    root.dataset.textScale = preferences.textScale;

    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const effectiveReduced =
      preferences.motion === "reduced" ||
      (preferences.motion === "system" && prefersReduced);
    root.dataset.motion = effectiveReduced ? "reduced" : "enabled";

    setTheme(preferences.theme);
    setLanguage(preferences.language);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    }
  }, [preferences, setTheme]);

  useEffect(() => {
    let active = true;
    const seq = requestSeqRef.current;
    fetch("/api/settings/preferences")
      .then((res) => (res.ok ? (res.json() as Promise<UserPreferences>) : null))
      .then((data) => {
        if (active && data && seq === requestSeqRef.current) {
          preferencesRef.current = data;
          setPreferences(data);
        }
      })
      .catch(() => {
        // Offline / local fallback already loaded from localStorage.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const next = {
          ...DEFAULT_PREFERENCES,
          ...(JSON.parse(event.newValue) as Partial<UserPreferences>),
        };
        preferencesRef.current = next;
        setPreferences(next);
      } catch {
        // Ignore malformed cross-tab state and retain the last valid settings.
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const updatePreferences = useCallback(
    async (patch: UpdateUserPreferencesInput) => {
      const seq = ++requestSeqRef.current;
      const previous = preferencesRef.current;
      const optimistic = {
        ...previous,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      preferencesRef.current = optimistic;
      setPreferences(optimistic);
      setSaveStatus("saving");
      try {
        const res = await fetch("/api/settings/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = (await res.json()) as UserPreferences;
        if (seq === requestSeqRef.current) {
          preferencesRef.current = saved;
          setPreferences(saved);
          setSaveStatus("saved");
        }
      } catch {
        if (seq === requestSeqRef.current) {
          preferencesRef.current = previous;
          setPreferences(previous);
          setSaveStatus("error");
        }
      }
    },
    [],
  );

  const resetPreferences = useCallback(async () => {
    setSaveStatus("saving");
    try {
      const res = await fetch("/api/settings/preferences/reset", {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reset = (await res.json()) as UserPreferences;
      preferencesRef.current = reset;
      setPreferences(reset);
      setSaveStatus("saved");
    } catch {
      preferencesRef.current = DEFAULT_PREFERENCES;
      setPreferences(DEFAULT_PREFERENCES);
      setSaveStatus("error");
    }
  }, []);

  const value = useMemo(
    () => ({
      preferences,
      saveStatus,
      loading,
      updatePreferences,
      resetPreferences,
    }),
    [preferences, saveStatus, loading, updatePreferences, resetPreferences],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferencesContextValue {
  const ctx = useContext(UserPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useUserPreferences must be used within UserPreferencesProvider",
    );
  }
  return ctx;
}
