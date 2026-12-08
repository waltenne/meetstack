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
  type AccentColor,
  type WorkspaceSettings,
} from "@meetstack/contracts";
import { useTheme } from "./ThemeContext.js";

interface AccentTokens {
  light: string;
  dark: string;
  lightForeground: string;
  darkForeground: string;
  hex: string;
}

const ACCENT_TOKENS: Record<AccentColor, AccentTokens> = {
  "#356c58": {
    light: "159 34% 32%",
    dark: "132 20% 72%",
    lightForeground: "80 18% 97%",
    darkForeground: "140 11% 7%",
    hex: "#356c58",
  },
  "#10b981": {
    light: "160 84% 30%",
    dark: "158 64% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "145 80% 8%",
    hex: "#10b981",
  },
  "#2563eb": {
    light: "221 83% 53%",
    dark: "217 91% 65%",
    lightForeground: "0 0% 100%",
    darkForeground: "222 47% 11%",
    hex: "#2563eb",
  },
  "#0891b2": {
    light: "188 91% 35%",
    dark: "188 86% 53%",
    lightForeground: "0 0% 100%",
    darkForeground: "192 80% 8%",
    hex: "#0891b2",
  },
  "#4f46e5": {
    light: "239 84% 60%",
    dark: "234 89% 74%",
    lightForeground: "0 0% 100%",
    darkForeground: "244 47% 12%",
    hex: "#4f46e5",
  },
  "#7c3aed": {
    light: "263 70% 50%",
    dark: "258 90% 76%",
    lightForeground: "0 0% 100%",
    darkForeground: "270 50% 10%",
    hex: "#7c3aed",
  },
  "#d97706": {
    light: "32 95% 44%",
    dark: "38 92% 50%",
    lightForeground: "40 100% 8%",
    darkForeground: "40 100% 8%",
    hex: "#d97706",
  },
  "#db2777": {
    light: "330 81% 47%",
    dark: "330 81% 67%",
    lightForeground: "0 0% 100%",
    darkForeground: "333 60% 10%",
    hex: "#db2777",
  },
  "#52525b": {
    light: "240 4% 34%",
    dark: "240 5% 72%",
    lightForeground: "0 0% 100%",
    darkForeground: "240 6% 10%",
    hex: "#52525b",
  },
};

interface WorkspaceSettingsContextValue {
  settings: WorkspaceSettings | null;
  loading: boolean;
  previewAccentColor: string | null;
  setPreviewAccentColor: (color: string | null) => void;
  commitSettings: (settings: WorkspaceSettings) => void;
  refresh: () => Promise<void>;
}

const WorkspaceSettingsContext =
  createContext<WorkspaceSettingsContextValue | null>(null);

export function WorkspaceSettingsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewAccentColor, setPreviewAccentColor] = useState<string | null>(
    null,
  );

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/settings/workspace", {
        headers: { "x-workspace-id": "default" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setSettings((await response.json()) as WorkspaceSettings);
    } catch {
      // Keep the static theme defaults when workspace settings are unavailable.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const requestedAccent = (
    previewAccentColor ??
    settings?.accentColor ??
    "#356c58"
  ).toLowerCase();
  const activeAccent: AccentColor = ACCENT_COLOR_VALUES.includes(
    requestedAccent as AccentColor,
  )
    ? (requestedAccent as AccentColor)
    : "#356c58";

  useEffect(() => {
    const root = document.documentElement;
    const tokens = ACCENT_TOKENS[activeAccent];
    const primary = resolvedTheme === "dark" ? tokens.dark : tokens.light;
    const primaryForeground =
      resolvedTheme === "dark" ? tokens.darkForeground : tokens.lightForeground;
    const hue = primary.split(" ")[0];
    const semanticAccent =
      resolvedTheme === "dark" ? `${hue} 22% 18%` : `${hue} 28% 93%`;

    root.style.setProperty("--primary", primary);
    root.style.setProperty("--primary-foreground", primaryForeground);
    root.style.setProperty("--ring", primary);
    root.style.setProperty("--accent", semanticAccent);
    root.style.setProperty(
      "--accent-foreground",
      resolvedTheme === "dark" ? "80 14% 94%" : "137 10% 14%",
    );
    root.style.setProperty("--sidebar-primary", primary);
    root.style.setProperty("--sidebar-primary-foreground", primaryForeground);
    root.style.setProperty("--color-primary", tokens.hex);
    root.style.setProperty("--color-accent", tokens.hex);
  }, [activeAccent, resolvedTheme]);

  const value = useMemo(
    () => ({
      settings,
      loading,
      previewAccentColor,
      setPreviewAccentColor,
      commitSettings: (next: WorkspaceSettings) => {
        setSettings(next);
        setPreviewAccentColor(null);
      },
      refresh,
    }),
    [settings, loading, previewAccentColor, refresh],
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
