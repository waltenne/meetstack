import type { QuizPodiumQuality } from "@meetstack/contracts";

export interface ResolvedQualityProfile {
  tier: "low" | "medium" | "high";
  dpr: number;
  antialias: boolean;
  shadows: boolean;
  bloom: boolean;
  physicalMaterials: boolean;
  particleCount: number;
  confettiCount: number;
  effectsMultiplier: number;
  idleTargetFps: number;
}

export function stepDownQualityTier(
  current: "low" | "medium" | "high",
): "low" | "medium" | "high" {
  if (current === "high") return "medium";
  return "low";
}

export function detectWebGLSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false });
    if (!gl) return false;
    const ext = gl.getExtension("WEBGL_lose_context");
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function resolveQualityProfile(
  requested: QuizPodiumQuality = "auto",
  reducedMotion = false,
  effectsIntensity: "low" | "medium" | "high" = "high",
): ResolvedQualityProfile {
  let tier: "low" | "medium" | "high" = "high";

  if (requested !== "auto") {
    tier = requested;
  } else if (typeof navigator !== "undefined") {
    const cores = navigator.hardwareConcurrency ?? 4;
    const dpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    if (reducedMotion || cores <= 2) {
      tier = "low";
    } else if (cores <= 4 || dpr > 2) {
      tier = "medium";
    } else {
      tier = "high";
    }
  }

  const rawDpr =
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const effectsMultiplier =
    effectsIntensity === "low"
      ? 0.45
      : effectsIntensity === "medium"
        ? 0.72
        : 1;

  if (tier === "low") {
    return {
      tier,
      dpr: Math.min(rawDpr, 1),
      antialias: false,
      shadows: false,
      bloom: false,
      physicalMaterials: false,
      particleCount: Math.max(20, Math.round(55 * effectsMultiplier)),
      confettiCount: Math.max(20, Math.round(45 * effectsMultiplier)),
      effectsMultiplier,
      idleTargetFps: 20,
    };
  }
  if (tier === "medium") {
    return {
      tier,
      dpr: Math.min(rawDpr, 1.5),
      antialias: true,
      shadows: true,
      bloom: false,
      physicalMaterials: true,
      particleCount: Math.max(30, Math.round(140 * effectsMultiplier)),
      confettiCount: Math.max(30, Math.round(160 * effectsMultiplier)),
      effectsMultiplier,
      idleTargetFps: 24,
    };
  }
  return {
    tier,
    dpr: Math.min(rawDpr, 2),
    antialias: true,
    shadows: true,
    bloom: !reducedMotion,
    physicalMaterials: true,
    particleCount: Math.max(40, Math.round(320 * effectsMultiplier)),
    confettiCount: Math.max(40, Math.round(480 * effectsMultiplier)),
    effectsMultiplier,
    idleTargetFps: 30,
  };
}
