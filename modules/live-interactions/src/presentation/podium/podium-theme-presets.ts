import type { QuizPodiumStyle } from "@meetstack/contracts";

export interface PodiumThemePreset {
  id: QuizPodiumStyle;
  label: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  floorColor: number;
  floorRoughness: number;
  floorMetalness: number;
  ringPrimary: number;
  ringSecondary: number;
  pylonColor: number;
  pylonEmissive: number;
  ambientColor: number;
  ambientIntensity: number;
  spotLeftColor: number;
  spotRightColor: number;
  spotCenterColor: number;
  particleColor: number;
  confettiPalette: number[];
  overlayBg: string;
  overlayBorder: string;
  titleAccent: string;
}

export const PODIUM_THEME_PRESETS: Record<QuizPodiumStyle, PodiumThemePreset> =
  {
    neon: {
      id: "neon",
      label: "Neon Arena",
      backgroundHex: 0x050714,
      fogHex: 0x080b20,
      fogDensity: 0.032,
      floorColor: 0x0b1026,
      floorRoughness: 0.24,
      floorMetalness: 0.78,
      ringPrimary: 0x22d3ee,
      ringSecondary: 0x8b5cf6,
      pylonColor: 0x111834,
      pylonEmissive: 0x6366f1,
      ambientColor: 0x6d7cff,
      ambientIntensity: 0.55,
      spotLeftColor: 0x38bdf8,
      spotRightColor: 0xa855f7,
      spotCenterColor: 0xfbbf24,
      particleColor: 0x67e8f9,
      confettiPalette: [0x22d3ee, 0xa855f7, 0xfbbf24, 0xf43f5e, 0x34d399],
      overlayBg: "rgba(9, 13, 34, 0.84)",
      overlayBorder: "rgba(56, 189, 248, 0.45)",
      titleAccent: "#22d3ee",
    },
    awards: {
      id: "awards",
      label: "Cinematic Awards",
      backgroundHex: 0x060608,
      fogHex: 0x0b0907,
      fogDensity: 0.03,
      floorColor: 0x100e0c,
      floorRoughness: 0.2,
      floorMetalness: 0.82,
      ringPrimary: 0xf59e0b,
      ringSecondary: 0xfde68a,
      pylonColor: 0x161310,
      pylonEmissive: 0xd97706,
      ambientColor: 0xfde68a,
      ambientIntensity: 0.45,
      spotLeftColor: 0xfbbf24,
      spotRightColor: 0xf59e0b,
      spotCenterColor: 0xfffbeb,
      particleColor: 0xfcd34d,
      confettiPalette: [0xfbbf24, 0xfde68a, 0xffffff, 0xd97706, 0x92400e],
      overlayBg: "rgba(15, 12, 9, 0.86)",
      overlayBorder: "rgba(245, 158, 11, 0.5)",
      titleAccent: "#fbbf24",
    },
    arcade: {
      id: "arcade",
      label: "Retro Arcade",
      backgroundHex: 0x0e0524,
      fogHex: 0x150836,
      fogDensity: 0.028,
      floorColor: 0x180a3d,
      floorRoughness: 0.34,
      floorMetalness: 0.55,
      ringPrimary: 0xec4899,
      ringSecondary: 0x22d3ee,
      pylonColor: 0x1e104c,
      pylonEmissive: 0xec4899,
      ambientColor: 0xc084fc,
      ambientIntensity: 0.65,
      spotLeftColor: 0xec4899,
      spotRightColor: 0x22d3ee,
      spotCenterColor: 0xfacc15,
      particleColor: 0xa3e635,
      confettiPalette: [0xec4899, 0x22d3ee, 0xa3e635, 0xfacc15, 0x8b5cf6],
      overlayBg: "rgba(22, 8, 52, 0.86)",
      overlayBorder: "rgba(236, 72, 153, 0.5)",
      titleAccent: "#ec4899",
    },
    classic: {
      id: "classic",
      label: "MeetStack Classic",
      backgroundHex: 0x0a0f1c,
      fogHex: 0x0f172a,
      fogDensity: 0.026,
      floorColor: 0x111827,
      floorRoughness: 0.3,
      floorMetalness: 0.62,
      ringPrimary: 0x356c58,
      ringSecondary: 0x64748b,
      pylonColor: 0x1e293b,
      pylonEmissive: 0x10b981,
      ambientColor: 0x94a3b8,
      ambientIntensity: 0.6,
      spotLeftColor: 0x34d399,
      spotRightColor: 0x60a5fa,
      spotCenterColor: 0xfbbf24,
      particleColor: 0x6ee7b7,
      confettiPalette: [0x356c58, 0x34d399, 0xfbbf24, 0x60a5fa, 0xf8fafc],
      overlayBg: "rgba(15, 23, 42, 0.86)",
      overlayBorder: "rgba(52, 211, 153, 0.4)",
      titleAccent: "#34d399",
    },
  };

export function resolvePodiumThemePreset(
  style: QuizPodiumStyle | undefined,
  accentHex?: string,
): PodiumThemePreset {
  const base =
    PODIUM_THEME_PRESETS[style ?? "awards"] ?? PODIUM_THEME_PRESETS.awards;
  if (
    base.id === "classic" &&
    accentHex &&
    /^#[0-9a-fA-F]{6}$/.test(accentHex)
  ) {
    const parsed = Number.parseInt(accentHex.slice(1), 16);
    return {
      ...base,
      ringPrimary: parsed,
      pylonEmissive: parsed,
      titleAccent: accentHex,
    };
  }
  return base;
}
