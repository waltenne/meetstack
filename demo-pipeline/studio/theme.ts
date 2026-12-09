export const MEETSTACK_COLORS = {
  background: "#111513",
  surface: "#1D2420",
  surfaceElevated: "#242D28",
  foreground: "#F1F3EE",
  muted: "#A1AAA2",
  primary: "#A8C5AE",
  teal: "#5E9E8D",
  terracotta: "#D4A18A",
  border: "#334139",
  borderSubtle: "rgba(168, 197, 174, 0.16)",
} as const;

export const MEETSTACK_FONTS = {
  sans: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
} as const;

export const VIDEO_DIMENSIONS = {
  width: 1920,
  height: 1080,
} as const;

export const PREVIEW_DIMENSIONS = {
  width: 1280,
  height: 720,
} as const;
