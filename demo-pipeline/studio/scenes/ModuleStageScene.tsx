import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../components/AmbientBackdrop";
import { BrowserFrame } from "../components/BrowserFrame";
import { PhoneMockup } from "../components/PhoneMockup";
import { SceneOverlay } from "../components/SceneOverlay";
import { SmartVideo } from "../components/SmartVideo";
import { MEETSTACK_COLORS } from "../theme";
import type { ModuleSceneConfig, ShowcaseLocale } from "../types";

interface ModuleStageSceneProps {
  config: ModuleSceneConfig;
  locale: ShowcaseLocale;
  clipDurations: Record<string, number>;
  availableClips: string[];
  totalSceneFrames: number;
}

export const ModuleStageScene: React.FC<ModuleStageSceneProps> = ({
  config,
  locale,
  clipDurations,
  availableClips,
  totalSceneFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const stageEntrance = spring({
    fps,
    frame,
    config: { damping: 20, stiffness: 115, mass: 0.9 },
    durationInFrames: Math.round(fps * 0.8),
  });

  const phoneEntrance = spring({
    fps,
    frame: Math.max(0, frame - Math.round(fps * 0.28)),
    config: { damping: 16, stiffness: 105, mass: 0.95 },
    durationInFrames: Math.round(fps * 0.95),
  });

  const stageTranslateY = interpolate(stageEntrance, [0, 1], [22, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const phoneTranslateY = interpolate(phoneEntrance, [0, 1], [48, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const phoneScale = interpolate(phoneEntrance, [0, 1], [0.92, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const maxZoom = config.highImpact ? 1.06 : 1.035;
  const slowZoom = interpolate(frame, [0, totalSceneFrames], [1.0, maxZoom], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const subtlePhoneFloat = Math.sin((frame / fps) * 1.4) * 4;

  const secondaryColor = config.highImpact
    ? MEETSTACK_COLORS.primary
    : MEETSTACK_COLORS.teal;

  return (
    <AbsoluteFill>
      <AmbientBackdrop
        accentColor={config.accentColor}
        secondaryColor={secondaryColor}
        intensity={config.highImpact ? 0.22 : 0.14}
      />

      <AbsoluteFill
        style={{
          padding: "40px 64px 44px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          boxSizing: "border-box",
        }}
      >
        <SceneOverlay
          badge={config.badge}
          headline={config.headline[locale]}
          accentColor={config.accentColor}
        />

        {/* Dual-device stage + floating smartphone composition */}
        <div
          style={{
            flex: 1,
            position: "relative",
            display: "flex",
            alignItems: "center",
          }}
        >
          {/* Stage desktop on left/center */}
          <div
            style={{
              opacity: stageEntrance,
              transform: `translateY(${stageTranslateY}px)`,
            }}
          >
            <BrowserFrame
              url={config.urlPath}
              accentColor={config.accentColor}
              width={1520}
              height={880}
              scale={slowZoom}
            >
              <SmartVideo
                clipName={config.stageClip}
                sceneDurationSec={config.durationSec}
                clipDurations={clipDurations}
                availableClips={availableClips}
              />
            </BrowserFrame>
          </div>

          {/* Floating audience smartphone mockup on bottom-right */}
          <div
            style={{
              position: "absolute",
              right: 8,
              bottom: -6,
              zIndex: 10,
              opacity: phoneEntrance,
              transform: `translateY(${phoneTranslateY + subtlePhoneFloat}px) scale(${phoneScale})`,
            }}
          >
            <PhoneMockup
              accentColor={config.accentColor}
              width={344}
              height={726}
              label={locale === "pt-BR" ? "PLATEIA AO VIVO" : "LIVE AUDIENCE"}
            >
              <SmartVideo
                clipName={config.mobileClip}
                sceneDurationSec={config.durationSec}
                clipDurations={clipDurations}
                availableClips={availableClips}
              />
            </PhoneMockup>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
