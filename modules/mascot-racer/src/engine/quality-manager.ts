import type { GraphicsQualityProfile } from "@meetstack/contracts";

export interface QualityPreset {
  profile: GraphicsQualityProfile;
  targetFps: number;
  maxDpr: number;
  enableShadows: boolean;
  particleBudget: number;
  dynamicCamera: boolean;
  propDensity: number;
}

export const QUALITY_PRESETS: Record<GraphicsQualityProfile, QualityPreset> = {
  eco: {
    profile: "eco",
    targetFps: 30,
    maxDpr: 1,
    enableShadows: false,
    particleBudget: 16,
    dynamicCamera: false,
    propDensity: 0.5,
  },
  balanced: {
    profile: "balanced",
    targetFps: 60,
    maxDpr: 1.5,
    enableShadows: true,
    particleBudget: 48,
    dynamicCamera: true,
    propDensity: 1,
  },
  cinematic: {
    profile: "cinematic",
    targetFps: 60,
    maxDpr: 2,
    enableShadows: true,
    particleBudget: 96,
    dynamicCamera: true,
    propDensity: 1.35,
  },
};

export function isWebGLAvailable(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}
