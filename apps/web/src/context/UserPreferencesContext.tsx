import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ACCENT_COLOR_VALUES,
  UserPreferencesSchema,
  type AccentColor,
  type DensityPreference,
  type MotionPreference,
  type TextScale,
  type ThemeFamily,
  type ThemePreference,
  type UpdateUserPreferencesInput,
  type UserPreferences,
} from "@meetstack/contracts";
import { studioFetch } from "@meetstack/ui";
import { useTheme } from "./ThemeContext.js";
import {
  getSessionEpoch,
  resolveAuthSession,
} from "../lib/auth-bootstrap.js";
import { useWorkspaceSettings } from "./WorkspaceSettingsContext.js";
import { isSupportedLanguage, setLanguage } from "../i18n/index.js";
import {
  getAccentCssVariables,
  isPublicOrStageRoute,
  resolveAccentColorId,
} from "../lib/accent-tokens.js";
import {
  resolveAppearancePreferences,
  type ResolvedAppearancePreferences,
} from "../lib/theme-registry.js";

const STORAGE_KEY = "meetstack_user_prefs";

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultRoute: "catalog",
  sidebarBehavior: "adaptive",
  confirmDestructiveActions: true,
  theme: null,
  themeFamily: null,
  accentColor: null,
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

export type UpdatePreferencesResult = {
  ok: boolean;
  status?: number;
  error?: string;
};

export interface AppearancePreviewPatch {
  themeFamily?: ThemeFamily | null;
  theme?: ThemePreference | null;
  accentColor?: AccentColor | null;
  density?: DensityPreference;
  motion?: MotionPreference;
  highContrast?: boolean;
  textScale?: TextScale;
}

interface UserPreferencesContextValue {
  preferences: UserPreferences;
  saveStatus: SaveStatus;
  loading: boolean;
  previewAccentColor: AccentColor | null;
  setPreviewAccentColor: (color: AccentColor | null) => void;
  appearancePreview: AppearancePreviewPatch | null;
  setAppearancePreview: (patch: AppearancePreviewPatch | null) => void;
  resolvedAppearance: ResolvedAppearancePreferences;
  effectiveAppearance: ResolvedAppearancePreferences;
  updatePreferences: (
    patch: UpdateUserPreferencesInput,
    options?: { strict?: boolean },
  ) => Promise<UpdatePreferencesResult>;
  resetPreferences: () => Promise<void>;
  /**
   * True when editing another user's preferences from the admin UI.
   * Scoped providers must not apply DOM, theme, i18n or localStorage effects.
   */
  scoped: boolean;
}

export interface UserPreferencesActionsContextValue {
  updatePreferences: (
    patch: UpdateUserPreferencesInput,
    options?: { strict?: boolean },
  ) => Promise<UpdatePreferencesResult>;
  resetPreferences: () => Promise<void>;
  setPreviewAccentColor: (color: AccentColor | null) => void;
  setAppearancePreview: (patch: AppearancePreviewPatch | null) => void;
}

const UserPreferencesActionsContext =
  createContext<UserPreferencesActionsContextValue | null>(null);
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
            : null,
        themeFamily:
          legacyTheme === "light" ||
          legacyTheme === "dark" ||
          legacyTheme === "system"
            ? "original"
            : null,
        density: "comfortable",
        language: isSupportedLanguage(legacyLanguage)
          ? legacyLanguage
          : DEFAULT_PREFERENCES.language,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const migrated: Partial<UserPreferences> = { ...parsed };
    if (!("themeFamily" in parsed)) {
      migrated.themeFamily = "original";
    }
    if (!("theme" in parsed)) {
      const legacyTheme = localStorage.getItem("meetstack_theme");
      if (
        legacyTheme === "light" ||
        legacyTheme === "dark" ||
        legacyTheme === "system"
      ) {
        migrated.theme = legacyTheme;
      }
    }
    if (migrated.accentColor !== undefined && migrated.accentColor !== null) {
      migrated.accentColor = resolveAccentColorId(migrated.accentColor);
    }
    const result = UserPreferencesSchema.safeParse({
      ...DEFAULT_PREFERENCES,
      ...migrated,
    });
    if (result.success) return result.data;
    return {
      ...DEFAULT_PREFERENCES,
      language: isSupportedLanguage(migrated.language)
        ? migrated.language
        : DEFAULT_PREFERENCES.language,
      theme:
        migrated.theme === "light" ||
        migrated.theme === "dark" ||
        migrated.theme === "system"
          ? migrated.theme
          : null,
      themeFamily:
        migrated.themeFamily === "original" ||
        migrated.themeFamily === "graphite" ||
        migrated.themeFamily === "slate" ||
        migrated.themeFamily === "midnight" ||
        migrated.themeFamily === "stone" ||
        migrated.themeFamily === "studio"
          ? migrated.themeFamily
          : null,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function applyPreviewToPreferences(
  preferences: UserPreferences,
  preview: AppearancePreviewPatch | null,
): UserPreferences {
  if (!preview) return preferences;
  const merged = { ...preferences };
  if ("themeFamily" in preview)
    merged.themeFamily = preview.themeFamily ?? null;
  if ("theme" in preview) merged.theme = preview.theme ?? null;
  if ("accentColor" in preview) {
    merged.accentColor = preview.accentColor ?? null;
  }
  if ("density" in preview && preview.density) merged.density = preview.density;
  if ("motion" in preview && preview.motion) merged.motion = preview.motion;
  if ("highContrast" in preview) {
    merged.highContrast = preview.highContrast ?? false;
  }
  if ("textScale" in preview && preview.textScale) {
    merged.textScale = preview.textScale;
  }
  return merged;
}

export function UserPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setTheme, setThemeFamily, systemTheme } = useTheme();
  const {
    workspaceVisualDefaults,
    previewAccentColor: workspacePreviewAccentColor,
  } = useWorkspaceSettings();
  const [preferences, setPreferences] =
    useState<UserPreferences>(loadLocalPreferences);
  const [appearancePreview, setAppearancePreview] =
    useState<AppearancePreviewPatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const requestSeqRef = useRef(0);
  const preferencesRef = useRef(preferences);

  const previewAccentColor = appearancePreview?.accentColor ?? null;

  const setPreviewAccentColor = useCallback((color: AccentColor | null) => {
    setAppearancePreview((previous) => {
      if (color === null) {
        if (!previous) return null;
        const next = { ...previous };
        delete next.accentColor;
        return Object.keys(next).length > 0 ? next : null;
      }
      return { ...(previous ?? {}), accentColor: color };
    });
  }, []);

  // Persist confirmed preferences only; previews never write to storage.
  useEffect(() => {
    preferencesRef.current = preferences;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      } catch {
        // Ignore storage quota errors.
      }
    }
    setLanguage(preferences.language);
  }, [preferences]);

  // Sync theme/i18n for scoped previews when necessary.
  useEffect(() => {
    if (typeof window !== "undefined") {
      const legacyTheme = preferences.theme;
      if (legacyTheme) {
        // Keep the legacy key readable for older bundles during rollout.
        try {
          localStorage.setItem("meetstack_theme", legacyTheme);
        } catch {
          // ignore
        }
      }
    }
  }, [preferences.theme]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadPreferences = async () => {
      const seq = requestSeqRef.current;
      const capturedEpoch = getSessionEpoch();
      try {
        const authResult = await resolveAuthSession({
          signal: controller.signal,
        });
        if (
          !active ||
          controller.signal.aborted ||
          capturedEpoch !== getSessionEpoch()
        ) {
          return;
        }
        if (authResult.status !== "authenticated" || !authResult.user) {
          return;
        }
        const res = await fetch("/api/settings/preferences", {
          credentials: "include",
          signal: controller.signal,
        });
        if (
          !active ||
          controller.signal.aborted ||
          capturedEpoch !== getSessionEpoch() ||
          !res.ok
        ) {
          return;
        }
        const data = (await res.json()) as UserPreferences;
        if (
          active &&
          !controller.signal.aborted &&
          capturedEpoch === getSessionEpoch() &&
          seq === requestSeqRef.current
        ) {
          const parsed = UserPreferencesSchema.parse(data);
          preferencesRef.current = parsed;
          setPreferences(parsed);
        }
      } catch {
        // Offline / local fallback already loaded from localStorage.
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadPreferences();

    const onAuthChanged = () => {
      requestSeqRef.current += 1;
      void loadPreferences();
    };
    window.addEventListener("meetstack:auth-changed", onAuthChanged);
    window.addEventListener("meetstack:auth-session-changed", onAuthChanged);

    return () => {
      active = false;
      controller.abort();
      window.removeEventListener("meetstack:auth-changed", onAuthChanged);
      window.removeEventListener(
        "meetstack:auth-session-changed",
        onAuthChanged,
      );
    };
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = UserPreferencesSchema.parse({
          ...DEFAULT_PREFERENCES,
          ...(JSON.parse(event.newValue) as Partial<UserPreferences>),
        });
        preferencesRef.current = parsed;
        setPreferences(parsed);
      } catch {
        // Ignore malformed cross-tab state and retain the last valid settings.
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const effectiveWorkspaceDefaults = useMemo(() => {
    const previewAccent =
      workspacePreviewAccentColor &&
      ACCENT_COLOR_VALUES.includes(
        workspacePreviewAccentColor.toLowerCase() as AccentColor,
      )
        ? (workspacePreviewAccentColor.toLowerCase() as AccentColor)
        : null;
    return {
      ...workspaceVisualDefaults,
      accentColor: previewAccent ?? workspaceVisualDefaults.accentColor,
    };
  }, [workspaceVisualDefaults, workspacePreviewAccentColor]);

  const isPublicRoute =
    typeof window !== "undefined" &&
    isPublicOrStageRoute(window.location.pathname);

  const resolvedAppearance = useMemo(
    () => resolveAppearancePreferences(preferences, workspaceVisualDefaults),
    [preferences, workspaceVisualDefaults],
  );

  const effectiveAppearance = useMemo(() => {
    if (isPublicRoute) {
      return resolveAppearancePreferences(
        {
          themeFamily: "original",
          theme: "dark",
          accentColor: workspaceVisualDefaults.accentColor,
          density: "comfortable",
          motion: "system",
          highContrast: false,
          textScale: "md",
        },
        workspaceVisualDefaults,
      );
    }
    return resolveAppearancePreferences(
      applyPreviewToPreferences(preferences, appearancePreview),
      effectiveWorkspaceDefaults,
    );
  }, [
    isPublicRoute,
    preferences,
    appearancePreview,
    effectiveWorkspaceDefaults,
    workspaceVisualDefaults,
  ]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const activeTheme: ThemePreference = effectiveAppearance.appearanceMode;
    const resolvedVariant =
      activeTheme === "system" ? systemTheme : activeTheme;
    setTheme(activeTheme);
    setThemeFamily(effectiveAppearance.themeFamily);
    root.dataset.interfaceScope = isPublicRoute ? "public" : "app";
    root.dataset.appearanceMode = activeTheme;
    root.dataset.themeFamily = effectiveAppearance.themeFamily;
    root.dataset.density = effectiveAppearance.density;
    root.dataset.contrast = effectiveAppearance.highContrast
      ? "high"
      : "normal";
    root.dataset.textScale = effectiveAppearance.textScale;

    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const effectiveReduced =
      effectiveAppearance.motion === "reduced" ||
      (effectiveAppearance.motion === "system" && prefersReduced);
    root.dataset.motion = effectiveReduced ? "reduced" : "enabled";

    const accentVariables = getAccentCssVariables(
      effectiveAppearance.accentColor,
      resolvedVariant,
    );
    Object.entries(accentVariables).forEach(([name, value]) => {
      root.style.setProperty(name, value);
    });
  }, [
    effectiveAppearance,
    isPublicRoute,
    systemTheme,
    setTheme,
    setThemeFamily,
  ]);

  const updatePreferences = useCallback(
    async (
      patch: UpdateUserPreferencesInput,
      options?: { strict?: boolean },
    ): Promise<UpdatePreferencesResult> => {
      const seq = ++requestSeqRef.current;
      const previous = preferencesRef.current;
      const optimistic = UserPreferencesSchema.parse({
        ...previous,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
      preferencesRef.current = optimistic;
      setPreferences(optimistic);
      setSaveStatus("saving");
      try {
        const res = await studioFetch("/api/settings/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          const err = new Error(errBody.error || `HTTP ${res.status}`);
          if (seq === requestSeqRef.current) {
            if (options?.strict) {
              preferencesRef.current = previous;
              setPreferences(previous);
            } else {
              preferencesRef.current = optimistic;
              setPreferences(optimistic);
            }
            setSaveStatus("error");
          }
          return { ok: false, status: res.status, error: err.message };
        }
        const saved = UserPreferencesSchema.parse(await res.json());
        if (seq === requestSeqRef.current) {
          preferencesRef.current = saved;
          setPreferences(saved);
          setSaveStatus("saved");
        }
        return { ok: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Network error";
        if (seq === requestSeqRef.current) {
          if (options?.strict) {
            preferencesRef.current = previous;
            setPreferences(previous);
          } else {
            // Preferences are local-first. Preserve the optimistic value when
            // optional server persistence is unavailable.
            preferencesRef.current = optimistic;
            setPreferences(optimistic);
          }
          setSaveStatus("error");
        }
        return { ok: false, error: message };
      }
    },
    [],
  );

  const resetPreferences = useCallback(async () => {
    setSaveStatus("saving");
    try {
      const res = await studioFetch("/api/settings/preferences/reset", {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reset = UserPreferencesSchema.parse(await res.json());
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
      previewAccentColor,
      setPreviewAccentColor,
      appearancePreview,
      setAppearancePreview,
      resolvedAppearance,
      effectiveAppearance,
      updatePreferences,
      resetPreferences,
      scoped: false,
    }),
    [
      preferences,
      saveStatus,
      loading,
      previewAccentColor,
      setPreviewAccentColor,
      appearancePreview,
      resolvedAppearance,
      effectiveAppearance,
      updatePreferences,
      resetPreferences,
    ],
  );

  const actionsValue = useMemo<UserPreferencesActionsContextValue>(
    () => ({
      updatePreferences,
      resetPreferences,
      setPreviewAccentColor,
      setAppearancePreview,
    }),
    [
      updatePreferences,
      resetPreferences,
      setPreviewAccentColor,
      setAppearancePreview,
    ],
  );

  return (
    <UserPreferencesActionsContext.Provider value={actionsValue}>
      <UserPreferencesContext.Provider value={value}>
        {children}
      </UserPreferencesContext.Provider>
    </UserPreferencesActionsContext.Provider>
  );
}

/**
 * Preferences provider scoped to another user's account (admin edit-user UI).
 * It reuses the same panels but mutates the target user via admin endpoints and
 * never touches the admin's DOM, theme, language or localStorage.
 */
export function ScopedUserPreferencesProvider({
  userId,
  initialPreferences,
  children,
}: {
  userId: string;
  initialPreferences: UserPreferences;
  children: React.ReactNode;
}) {
  const [preferences, setPreferences] =
    useState<UserPreferences>(initialPreferences);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const requestSeqRef = useRef(0);
  const preferencesRef = useRef(preferences);

  useEffect(() => {
    preferencesRef.current = initialPreferences;
    setPreferences(initialPreferences);
  }, [initialPreferences]);

  const endpoint = `/api/admin/users/${encodeURIComponent(userId)}/preferences`;

  const updatePreferences = useCallback(
    async (
      patch: UpdateUserPreferencesInput,
      _options?: { strict?: boolean },
    ): Promise<UpdatePreferencesResult> => {
      const seq = ++requestSeqRef.current;
      const previous = preferencesRef.current;
      const optimistic = UserPreferencesSchema.parse({
        ...previous,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
      preferencesRef.current = optimistic;
      setPreferences(optimistic);
      setSaveStatus("saving");
      try {
        const res = await studioFetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = UserPreferencesSchema.parse(await res.json());
        if (seq === requestSeqRef.current) {
          preferencesRef.current = saved;
          setPreferences(saved);
          setSaveStatus("saved");
        }
        return { ok: true };
      } catch (err) {
        if (seq === requestSeqRef.current) {
          preferencesRef.current = previous;
          setPreferences(previous);
          setSaveStatus("error");
        }
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to save",
        };
      }
    },
    [endpoint],
  );

  const resetPreferences = useCallback(async () => {
    setSaveStatus("saving");
    try {
      const res = await studioFetch(`${endpoint}/reset`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const reset = UserPreferencesSchema.parse(await res.json());
      preferencesRef.current = reset;
      setPreferences(reset);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  }, [endpoint]);

  const resolvedAppearance = useMemo(
    () => resolveAppearancePreferences(preferences),
    [preferences],
  );

  const value = useMemo(
    () => ({
      preferences,
      saveStatus,
      loading: false,
      previewAccentColor: null,
      setPreviewAccentColor: () => {},
      appearancePreview: null,
      setAppearancePreview: () => {},
      resolvedAppearance,
      effectiveAppearance: resolvedAppearance,
      updatePreferences,
      resetPreferences,
      scoped: true,
    }),
    [
      preferences,
      saveStatus,
      resolvedAppearance,
      updatePreferences,
      resetPreferences,
    ],
  );

  const actionsValue = useMemo<UserPreferencesActionsContextValue>(
    () => ({
      updatePreferences,
      resetPreferences,
      setPreviewAccentColor: () => {},
      setAppearancePreview: () => {},
    }),
    [updatePreferences, resetPreferences],
  );

  return (
    <UserPreferencesActionsContext.Provider value={actionsValue}>
      <UserPreferencesContext.Provider value={value}>
        {children}
      </UserPreferencesContext.Provider>
    </UserPreferencesActionsContext.Provider>
  );
}

export function useUserPreferencesActions(): UserPreferencesActionsContextValue {
  const ctx = useContext(UserPreferencesActionsContext);
  if (!ctx) {
    throw new Error(
      "useUserPreferencesActions must be used within UserPreferencesProvider",
    );
  }
  return ctx;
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
