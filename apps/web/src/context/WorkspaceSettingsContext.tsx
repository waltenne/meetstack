import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ACCENT_COLOR_VALUES,
  THEME_FAMILY_VALUES,
  ThemePreferenceSchema,
  type AccentColor,
  type WorkspaceSettings,
} from "@meetstack/contracts";
import {
  getSessionEpoch,
  resolveAuthSession,
} from "../lib/auth-bootstrap.js";
import { DEFAULT_ACCENT_COLOR } from "../lib/accent-tokens.js";
import type { AppearanceWorkspaceDefaults } from "../lib/theme-registry.js";

interface WorkspaceSettingsContextValue {
  settings: WorkspaceSettings | null;
  workspaceAccentColor: AccentColor;
  workspaceVisualDefaults: Required<AppearanceWorkspaceDefaults>;
  loading: boolean;
  previewAccentColor: string | null;
  setPreviewAccentColor: (color: string | null) => void;
  commitSettings: (settings: WorkspaceSettings) => void;
  refresh: () => Promise<void>;
}

const WORKSPACE_ACCENT_STORAGE_KEY = "meetstack_workspace_accent";
const WORKSPACE_VISUAL_STORAGE_KEY = "meetstack_workspace_visual";

interface CachedVisualDefaults {
  defaultThemeFamily?: string;
  defaultAppearanceMode?: string;
  accentColor?: string;
}

function normalizeAccent(value: unknown): AccentColor | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return ACCENT_COLOR_VALUES.includes(normalized as AccentColor)
    ? (normalized as AccentColor)
    : null;
}

function readCachedAccent(): AccentColor | null {
  if (typeof window === "undefined") return null;
  try {
    return normalizeAccent(localStorage.getItem(WORKSPACE_ACCENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

function readCachedVisual(): CachedVisualDefaults {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(WORKSPACE_VISUAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CachedVisualDefaults;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeCachedVisual(settings: Partial<WorkspaceSettings>): void {
  if (typeof window === "undefined") return;
  try {
    const payload: CachedVisualDefaults = {};
    if (
      typeof settings.defaultThemeFamily === "string" &&
      THEME_FAMILY_VALUES.includes(settings.defaultThemeFamily as never)
    ) {
      payload.defaultThemeFamily = settings.defaultThemeFamily;
    }
    if (
      ThemePreferenceSchema.safeParse(settings.defaultAppearanceMode).success
    ) {
      payload.defaultAppearanceMode = settings.defaultAppearanceMode;
    }
    const accent = normalizeAccent(settings.accentColor);
    if (accent) payload.accentColor = accent;
    if (Object.keys(payload).length > 0) {
      localStorage.setItem(
        WORKSPACE_VISUAL_STORAGE_KEY,
        JSON.stringify(payload),
      );
    }
  } catch {
    // Ignore storage write errors.
  }
}

function writeCachedAccent(accent: string | undefined): void {
  if (typeof window === "undefined" || !accent) return;
  const normalized = normalizeAccent(accent);
  if (!normalized) return;
  try {
    localStorage.setItem(WORKSPACE_ACCENT_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage write errors.
  }
}

const WorkspaceSettingsContext =
  createContext<WorkspaceSettingsContextValue | null>(null);

export function WorkspaceSettingsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [cachedAccent, setCachedAccent] = useState<AccentColor | null>(
    readCachedAccent,
  );
  const [cachedVisual, setCachedVisual] =
    useState<CachedVisualDefaults>(readCachedVisual);
  const [loading, setLoading] = useState(true);
  const [previewAccentColor, setPreviewAccentColor] = useState<string | null>(
    null,
  );

  const workspaceAccentColor = (normalizeAccent(settings?.accentColor) ??
    cachedAccent ??
    DEFAULT_ACCENT_COLOR) as AccentColor;

  const workspaceVisualDefaults = useMemo<
    Required<AppearanceWorkspaceDefaults>
  >(() => {
    const family =
      settings?.defaultThemeFamily ??
      (THEME_FAMILY_VALUES.includes(cachedVisual.defaultThemeFamily as never)
        ? (cachedVisual.defaultThemeFamily as Required<AppearanceWorkspaceDefaults>["defaultThemeFamily"])
        : "original");
    const modeRaw =
      settings?.defaultAppearanceMode ?? cachedVisual.defaultAppearanceMode;
    const parsedMode = ThemePreferenceSchema.safeParse(modeRaw);
    return {
      defaultThemeFamily: family,
      defaultAppearanceMode: parsedMode.success ? parsedMode.data : "dark",
      accentColor: workspaceAccentColor,
    };
  }, [settings, cachedVisual, workspaceAccentColor]);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const capturedEpoch = getSessionEpoch();
    try {
      const authResult = await resolveAuthSession({ signal });
      if (capturedEpoch !== getSessionEpoch() || signal?.aborted) return;
      if (authResult.status !== "authenticated" || !authResult.user) {
        setSettings(null);
        return;
      }
      const response = await fetch("/api/settings/workspace", {
        credentials: "include",
        headers: { "x-workspace-id": "default" },
        signal,
      });
      if (capturedEpoch !== getSessionEpoch() || signal?.aborted) return;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as WorkspaceSettings;
      if (capturedEpoch !== getSessionEpoch() || signal?.aborted) return;
      setSettings(data);
      writeCachedAccent(data.accentColor);
      writeCachedVisual(data);
      const nextCached = readCachedAccent();
      if (nextCached) setCachedAccent(nextCached);
      setCachedVisual(readCachedVisual());
    } catch {
      // Keep cached/static theme defaults when workspace settings are unavailable.
    } finally {
      if (capturedEpoch === getSessionEpoch() && !signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const onAuthChanged = () => {
      void refresh(controller.signal);
    };
    window.addEventListener("meetstack:auth-changed", onAuthChanged);
    window.addEventListener("meetstack:auth-session-changed", onAuthChanged);
    return () => {
      controller.abort();
      window.removeEventListener("meetstack:auth-changed", onAuthChanged);
      window.removeEventListener(
        "meetstack:auth-session-changed",
        onAuthChanged,
      );
    };
  }, [refresh]);

  const value = useMemo<WorkspaceSettingsContextValue>(
    () => ({
      settings,
      workspaceAccentColor,
      workspaceVisualDefaults,
      loading,
      previewAccentColor,
      setPreviewAccentColor,
      commitSettings: (next: WorkspaceSettings) => {
        setSettings(next);
        writeCachedAccent(next.accentColor);
        writeCachedVisual(next);
        const nextCached = readCachedAccent();
        if (nextCached) setCachedAccent(nextCached);
        setCachedVisual(readCachedVisual());
        setPreviewAccentColor(null);
      },
      refresh,
    }),
    [
      settings,
      workspaceAccentColor,
      workspaceVisualDefaults,
      loading,
      previewAccentColor,
      refresh,
    ],
  );

  return (
    <WorkspaceSettingsContext.Provider value={value}>
      {children}
    </WorkspaceSettingsContext.Provider>
  );
}

export function useWorkspaceSettings(): WorkspaceSettingsContextValue {
  const context = useContext(WorkspaceSettingsContext);
  if (!context) {
    throw new Error(
      "useWorkspaceSettings must be used within WorkspaceSettingsProvider",
    );
  }
  return context;
}
