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
import { SceneOverlay } from "../components/SceneOverlay";
import { SmartVideo } from "../components/SmartVideo";
import { MEETSTACK_COLORS } from "../theme";
import { COPY, DASHBOARD_DURATION_SEC, type ShowcaseLocale } from "../types";

interface DashboardSceneProps {
  locale: ShowcaseLocale;
  clipDurations: Record<string, number>;
  availableClips: string[];
  totalSceneFrames: number;
}

export const DashboardScene: React.FC<DashboardSceneProps> = ({
  locale,
  clipDurations,
  availableClips,
  totalSceneFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const frameEntrance = spring({
    fps,
    frame,
    config: { damping: 20, stiffness: 110, mass: 0.9 },
    durationInFrames: Math.round(fps * 0.85),
  });

  const frameTranslateY = interpolate(frameEntrance, [0, 1], [28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const slowZoom = interpolate(frame, [0, totalSceneFrames], [1.0, 1.04], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <AmbientBackdrop
        accentColor={MEETSTACK_COLORS.primary}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.14}
      />

      <AbsoluteFill
        style={{
          padding: "42px 64px 48px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
          boxSizing: "border-box",
        }}
      >
        <SceneOverlay
          badge={COPY.dashboard.badge}
          headline={COPY.dashboard.headline[locale]}
          accentColor={MEETSTACK_COLORS.primary}
        />

        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: frameEntrance,
            transform: `translateY(${frameTranslateY}px)`,
          }}
        >
          <BrowserFrame
            url={COPY.dashboard.urlPath}
            accentColor={MEETSTACK_COLORS.primary}
            width={1680}
            height={912}
            scale={slowZoom}
          >
            <SmartVideo
              clipName="dashboard-desktop.mp4"
              sceneDurationSec={DASHBOARD_DURATION_SEC}
              clipDurations={clipDurations}
              availableClips={availableClips}
            />
          </BrowserFrame>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
