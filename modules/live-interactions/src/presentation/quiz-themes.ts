import type { CSSProperties } from "react";
import type {
  QuizMotionIntensity,
  QuizVisualTheme,
} from "@meetstack/contracts";

export interface QuizThemeTokens {
  id: QuizVisualTheme;
  name: string;
  bgGradient: string;
  bgGradientLight: string;
  surface: string;
  surfaceLight: string;
  surfaceBorder: string;
  surfaceBorderLight: string;
  foreground: string;
  foregroundLight: string;
  muted: string;
  mutedLight: string;
  accentFallback: string;
  gold: string;
  radius: string;
  fontDisplay: string;
}

export const QUIZ_THEMES: Record<QuizVisualTheme, QuizThemeTokens> = {
  classic: {
    id: "classic",
    name: "MeetStack Classic",
    bgGradient:
      "linear-gradient(155deg, #090d16 0%, #111827 55%, #0b1320 100%)",
    bgGradientLight:
      "linear-gradient(155deg, #f8fafc 0%, #eef2f7 55%, #f1f5f9 100%)",
    surface: "rgba(17, 24, 39, 0.82)",
    surfaceLight: "rgba(255, 255, 255, 0.92)",
    surfaceBorder: "rgba(148, 163, 184, 0.22)",
    surfaceBorderLight: "rgba(15, 23, 42, 0.12)",
    foreground: "#f8fafc",
    foregroundLight: "#0f172a",
    muted: "#94a3b8",
    mutedLight: "#475569",
    accentFallback: "#356C58",
    gold: "#f59e0b",
    radius: "1rem",
    fontDisplay: "inherit",
  },
  arcade: {
    id: "arcade",
    name: "Arcade",
    bgGradient:
      "linear-gradient(135deg, #120826 0%, #24104a 52%, #0e1e3f 100%)",
    bgGradientLight:
      "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #e0f2fe 100%)",
    surface: "rgba(30, 18, 62, 0.84)",
    surfaceLight: "rgba(255, 255, 255, 0.92)",
    surfaceBorder: "rgba(167, 139, 250, 0.35)",
    surfaceBorderLight: "rgba(109, 40, 217, 0.2)",
    foreground: "#faf5ff",
    foregroundLight: "#1e103d",
    muted: "#c4b5fd",
    mutedLight: "#5b21b6",
    accentFallback: "#a855f7",
    gold: "#fbbf24",
    radius: "1.25rem",
    fontDisplay: "inherit",
  },
  gameshow: {
    id: "gameshow",
    name: "Game Show",
    bgGradient:
      "linear-gradient(145deg, #06132b 0%, #0d2454 50%, #071530 100%)",
    bgGradientLight:
      "linear-gradient(145deg, #eff6ff 0%, #dbeafe 50%, #fefce8 100%)",
    surface: "rgba(11, 29, 66, 0.86)",
    surfaceLight: "rgba(255, 255, 255, 0.94)",
    surfaceBorder: "rgba(251, 191, 36, 0.32)",
    surfaceBorderLight: "rgba(30, 58, 138, 0.2)",
    foreground: "#f8fafc",
    foregroundLight: "#0f172a",
    muted: "#93c5fd",
    mutedLight: "#1e3a8a",
    accentFallback: "#f59e0b",
    gold: "#fbbf24",
    radius: "1rem",
    fontDisplay: "inherit",
  },
  cozy: {
    id: "cozy",
    name: "Cozy",
    bgGradient:
      "linear-gradient(150deg, #1f1b18 0%, #2d2620 55%, #1d221f 100%)",
    bgGradientLight:
      "linear-gradient(150deg, #faf7f2 0%, #f3ece1 55%, #eef2ec 100%)",
    surface: "rgba(46, 39, 34, 0.86)",
    surfaceLight: "rgba(255, 253, 249, 0.94)",
    surfaceBorder: "rgba(214, 196, 176, 0.24)",
    surfaceBorderLight: "rgba(120, 96, 74, 0.18)",
    foreground: "#faf5ef",
    foregroundLight: "#29221c",
    muted: "#d6c4b0",
    mutedLight: "#6b5a4b",
    accentFallback: "#d97757",
    gold: "#eab308",
    radius: "1.25rem",
    fontDisplay: "inherit",
  },
};

export interface QuizAnswerStyle {
  letter: string;
  shape: string;
  shapeName: string;
  bg: string;
  bgSoft: string;
  border: string;
  text: string;
}

export const QUIZ_ANSWER_STYLES: readonly QuizAnswerStyle[] = [
  {
    letter: "A",
    shape: "▲",
    shapeName: "triangle",
    bg: "#e11d48",
    bgSoft: "rgba(225, 29, 72, 0.16)",
    border: "rgba(244, 63, 94, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "B",
    shape: "◆",
    shapeName: "diamond",
    bg: "#0284c7",
    bgSoft: "rgba(2, 132, 199, 0.16)",
    border: "rgba(56, 189, 248, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "C",
    shape: "●",
    shapeName: "circle",
    bg: "#d97706",
    bgSoft: "rgba(217, 119, 6, 0.16)",
    border: "rgba(251, 191, 36, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "D",
    shape: "■",
    shapeName: "square",
    bg: "#059669",
    bgSoft: "rgba(5, 150, 105, 0.16)",
    border: "rgba(52, 211, 153, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "E",
    shape: "★",
    shapeName: "star",
    bg: "#7c3aed",
    bgSoft: "rgba(124, 58, 237, 0.16)",
    border: "rgba(167, 139, 250, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "F",
    shape: "⬢",
    shapeName: "hexagon",
    bg: "#0d9488",
    bgSoft: "rgba(13, 148, 136, 0.16)",
    border: "rgba(45, 212, 191, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "G",
    shape: "✚",
    shapeName: "plus",
    bg: "#db2777",
    bgSoft: "rgba(219, 39, 119, 0.16)",
    border: "rgba(244, 114, 182, 0.55)",
    text: "#ffffff",
  },
  {
    letter: "H",
    shape: "⬟",
    shapeName: "pentagon",
    bg: "#4f46e5",
    bgSoft: "rgba(79, 70, 229, 0.16)",
    border: "rgba(129, 140, 248, 0.55)",
    text: "#ffffff",
  },
];

export function getAnswerStyle(index: number): QuizAnswerStyle {
  return QUIZ_ANSWER_STYLES[index % QUIZ_ANSWER_STYLES.length]!;
}

export function resolveQuizThemeStyle(options: {
  visualTheme?: QuizVisualTheme;
  colorMode?: "system" | "light" | "dark";
  accentColor?: string;
  motionIntensity?: QuizMotionIntensity;
  reducedMotion?: boolean;
}): {
  style: CSSProperties;
  isLight: boolean;
  motionAttr: QuizMotionIntensity;
} {
  const theme =
    QUIZ_THEMES[options.visualTheme ?? "classic"] ?? QUIZ_THEMES.classic;
  const prefersLight =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const isLight =
    options.colorMode === "light" ||
    (options.colorMode === "system" && prefersLight);
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const motionAttr: QuizMotionIntensity =
    options.reducedMotion || prefersReduced
      ? "reduced"
      : (options.motionIntensity ?? "standard");

  const accent = options.accentColor || theme.accentFallback;

  const style = {
    background: isLight ? theme.bgGradientLight : theme.bgGradient,
    color: isLight ? theme.foregroundLight : theme.foreground,
    "--quiz-surface": isLight ? theme.surfaceLight : theme.surface,
    "--quiz-surface-border": isLight
      ? theme.surfaceBorderLight
      : theme.surfaceBorder,
    "--quiz-fg": isLight ? theme.foregroundLight : theme.foreground,
    "--quiz-muted": isLight ? theme.mutedLight : theme.muted,
    "--quiz-accent": accent,
    "--quiz-gold": theme.gold,
    "--quiz-radius": theme.radius,
  } as CSSProperties;

  return { style, isLight, motionAttr };
}
