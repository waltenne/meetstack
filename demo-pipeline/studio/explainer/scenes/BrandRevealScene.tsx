import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../../components/AmbientBackdrop";
import { BrowserFrame } from "../../components/BrowserFrame";
import { SmartVideo } from "../../components/SmartVideo";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../../theme";
import { KineticHeadline } from "../components/KineticText";
import {
  resolveAccentColor,
  resolveClipDurationsForSmartVideo,
  type ExplainerTimelineScene,
} from "../types";

interface BrandRevealSceneProps {
  scene: ExplainerTimelineScene;
  mediaPrefix: string;
  clipDurations: Record<string, number>;
}

export const BrandRevealScene: React.FC<BrandRevealSceneProps> = ({
  scene,
  mediaPrefix,
  clipDurations,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(90, scene.durationFrames);
  const accentColor = resolveAccentColor(scene.accent);

  // Split: First ~40% brand logo reveal, Last ~60% animated clip-path wipe into real Dashboard
  const splitFrame = Math.round(totalFrames * 0.4);
  const wipeDuration = Math.min(
    26,
    Math.max(14, Math.round(totalFrames * 0.12)),
  );

  // Phase 1: Logo + Concentric Rings + Wordmark
  const logoSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 15, stiffness: 135, mass: 0.9 },
  });
  const logoScale = interpolate(logoSpring, [0, 1], [0.55, 1]);
  const logoOpacity = interpolate(logoSpring, [0, 0.5, 1], [0, 1, 1]);

  const sublineSpring = spring({
    frame: Math.max(0, frame - 22),
    fps,
    config: { damping: 18, stiffness: 120 },
  });

  // Concentric expanding rings
  const ring1Progress = interpolate(frame, [2, splitFrame + 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const ring2Progress = interpolate(frame, [10, splitFrame + 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const ring3Progress = interpolate(frame, [18, splitFrame + 28], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  // Transition progress from Brand Reveal -> Dashboard Wipe
  const wipeProgress = interpolate(
    frame,
    [splitFrame - 4, splitFrame + wipeDuration],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    },
  );

  // Phase 1 fades smoothly out as Phase 2 wipes in
  const phase1Opacity = interpolate(wipeProgress, [0, 0.65], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const phase1Scale = interpolate(wipeProgress, [0, 1], [1, 0.9]);

  // Phase 2: Clip-path mask wipe (inset collapsing smoothly to 0%)
  const verticalInset = interpolate(wipeProgress, [0, 1], [50, 0]);
  const horizontalInset = interpolate(wipeProgress, [0, 1], [14, 0]);
  const clipRadius = interpolate(wipeProgress, [0, 1], [32, 0]);

  // Subtle camera zoom inside the Dashboard BrowserFrame during Phase 2
  const dashboardZoom = interpolate(
    frame,
    [splitFrame, totalFrames],
    [1.0, 1.055],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const dashboardHeaderOpacity = interpolate(wipeProgress, [0.35, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const { resolvedClipPath, resolvedDurations } =
    resolveClipDurationsForSmartVideo(
      mediaPrefix,
      scene.desktopClip,
      clipDurations,
    );

  const phase2DurationSec = Math.max(
    1,
    (totalFrames - splitFrame) / Math.max(1, fps),
  );

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AmbientBackdrop
        accentColor={accentColor}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.2}
      />

      {/* PHASE 1: Dramatic Brand Logo Reveal + Concentric Glow Rings */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingBottom: 90,
          opacity: phase1Opacity,
          transform: `scale(${phase1Scale})`,
          pointerEvents: "none",
        }}
      >
        {/* Expanding concentric rings */}
        {[
          { p: ring1Progress, size: 540, color: MEETSTACK_COLORS.primary },
          { p: ring2Progress, size: 780, color: MEETSTACK_COLORS.teal },
          { p: ring3Progress, size: 1020, color: MEETSTACK_COLORS.primary },
        ].map((ring, idx) => (
          <div
            key={idx}
            style={{
              position: "absolute",
              width: ring.size,
              height: ring.size,
              borderRadius: "50%",
              border: `1.5px solid ${ring.color}`,
              opacity: interpolate(ring.p, [0, 0.25, 1], [0, 0.42, 0]),
              transform: `scale(${interpolate(ring.p, [0, 1], [0.28, 1.15])})`,
              boxShadow: `0 0 36px ${ring.color}30`,
            }}
          />
        ))}

        {/* Official Logo Badge */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 28,
          }}
        >
          <div
            style={{
              width: 176,
              height: 176,
              borderRadius: 42,
              backgroundColor: MEETSTACK_COLORS.surface,
              border: `2px solid ${MEETSTACK_COLORS.primary}66`,
              padding: 24,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `scale(${logoScale})`,
              opacity: logoOpacity,
              boxShadow: `0 32px 84px rgba(0, 0, 0, 0.65), 0 0 80px ${MEETSTACK_COLORS.primary}38`,
            }}
          >
            <Img
              src={staticFile("logo-512.png")}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>

          {/* Kinetic MeetStack Wordmark */}
          <KineticHeadline
            text={scene.headline || "MeetStack"}
            startFrame={10}
            staggerFrames={4}
            fontSize={92}
            lineHeight={1.0}
            color={MEETSTACK_COLORS.foreground}
          />

          {/* Subline */}
          {scene.subline ? (
            <p
              style={{
                margin: 0,
                maxWidth: 780,
                textAlign: "center",
                fontFamily: MEETSTACK_FONTS.sans,
                fontSize: 27,
                lineHeight: 1.4,
                color: MEETSTACK_COLORS.muted,
                opacity: sublineSpring,
                transform: `translateY(${interpolate(sublineSpring, [0, 1], [16, 0])}px)`,
              }}
            >
              {scene.subline}
            </p>
          ) : null}
        </div>
      </AbsoluteFill>

      {/* PHASE 2: Clip-path Mask Wipe into Real Localized Dashboard */}
      {wipeProgress > 0.001 ? (
        <AbsoluteFill
          style={{
            clipPath: `inset(${verticalInset}% ${horizontalInset}% ${verticalInset}% ${horizontalInset}% round ${clipRadius}px)`,
            padding: "46px 76px 104px 76px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          {/* Compact Top Editorial Strip */}
          <div
            style={{
              width: "100%",
              maxWidth: 1580,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: dashboardHeaderOpacity,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 11,
                  backgroundColor: MEETSTACK_COLORS.surface,
                  border: `1px solid ${MEETSTACK_COLORS.border}`,
                  padding: 6,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Img
                  src={staticFile("logo-512.png")}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                  }}
                />
              </div>
              <span
                style={{
                  fontFamily: MEETSTACK_FONTS.sans,
                  fontSize: 28,
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: MEETSTACK_COLORS.foreground,
                }}
              >
                MeetStack
              </span>
              <span
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  backgroundColor: "rgba(29, 36, 32, 0.9)",
                  border: `1px solid ${accentColor}55`,
                  fontFamily: MEETSTACK_FONTS.mono,
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  color: accentColor,
                }}
              >
                {scene.badge}
              </span>
            </div>

            {scene.subline ? (
              <span
                style={{
                  fontFamily: MEETSTACK_FONTS.sans,
                  fontSize: 19,
                  color: MEETSTACK_COLORS.muted,
                }}
              >
                {scene.subline}
              </span>
            ) : null}
          </div>

          {/* Dashboard BrowserFrame */}
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <BrowserFrame
              url="meetstack.local/dashboard"
              accentColor={accentColor}
              width={1580}
              height={848}
              scale={dashboardZoom}
            >
              {resolvedClipPath ? (
                <SmartVideo
                  clipName={resolvedClipPath}
                  sceneDurationSec={phase2DurationSec}
                  clipDurations={resolvedDurations}
                  availableClips={[]}
                />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: MEETSTACK_COLORS.surface,
                    color: MEETSTACK_COLORS.muted,
                    fontFamily: MEETSTACK_FONTS.mono,
                    fontSize: 16,
                  }}
                >
                  MeetStack Dashboard
                </div>
              )}
            </BrowserFrame>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
