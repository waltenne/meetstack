import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../../components/AmbientBackdrop";
import { BrowserFrame } from "../../components/BrowserFrame";
import { PhoneMockup } from "../../components/PhoneMockup";
import { SmartVideo } from "../../components/SmartVideo";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../../theme";
import { KineticHeadline } from "../components/KineticText";
import {
  resolveAccentColor,
  resolveClipDurationsForSmartVideo,
  resolveSecondaryAccent,
  type ExplainerTimelineScene,
} from "../types";

interface ModuleExplainerSceneProps {
  scene: ExplainerTimelineScene;
  locale: "pt-BR" | "en-US";
  mediaPrefix: string;
  clipDurations: Record<string, number>;
}

const STAGE_URLS: Record<string, string> = {
  s03_presentations: "meetstack.local/presentations/stage",
  s04_quiz: "meetstack.local/quiz/stage",
  s05_wordcloud: "meetstack.local/wordcloud/stage",
  s06_livedraw: "meetstack.local/livedraw/stage",
  s07_mascotracer: "meetstack.local/mascotracer/stage",
};

export const ModuleExplainerScene: React.FC<ModuleExplainerSceneProps> = ({
  scene,
  locale,
  mediaPrefix,
  clipDurations,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(60, scene.durationFrames);
  const isMascotRacer = scene.id === "s07_mascotracer";

  const accentColor = resolveAccentColor(scene.accent);
  const secondaryColor = resolveSecondaryAccent(scene.accent);

  // Header entrance
  const badgeSpring = spring({
    frame: Math.max(0, frame - 2),
    fps,
    config: { damping: 18, stiffness: 165 },
  });
  const sublineSpring = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 20, stiffness: 135 },
  });

  // BrowserFrame reveal mask + slow directed zoom
  const stageMaskProgress = interpolate(frame, [4, 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const stageInsetBottom = interpolate(stageMaskProgress, [0, 1], [14, 0]);
  const stageInsetRight = interpolate(stageMaskProgress, [0, 1], [8, 0]);
  const stageTranslateY = interpolate(stageMaskProgress, [0, 1], [24, 0]);

  const maxZoom = isMascotRacer ? 1.07 : 1.042;
  const stageZoom = interpolate(frame, [0, totalFrames], [1.0, maxZoom], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Floating PhoneMockup spring slide-in from bottom-right
  const phoneSpring = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.95 },
  });
  const phoneOffsetX = interpolate(phoneSpring, [0, 1], [120, 0]);
  const phoneOffsetY = interpolate(phoneSpring, [0, 1], [140, 0]);
  const phoneOpacity = interpolate(phoneSpring, [0, 0.45, 1], [0, 1, 1]);
  const phoneFloatY = Math.sin(frame / 26) * 4;

  // Extra energetic pulse for Mascot Racer
  const racerPulse = isMascotRacer
    ? (Math.sin((frame / fps) * 4.5) + 1) / 2
    : 0;

  const stageClip = resolveClipDurationsForSmartVideo(
    mediaPrefix,
    scene.stageClip,
    clipDurations,
  );
  const mobileClip = resolveClipDurationsForSmartVideo(
    mediaPrefix,
    scene.mobileClip,
    clipDurations,
  );

  const stageUrl = STAGE_URLS[scene.id] ?? `meetstack.local/${scene.id}`;
  const phoneLabel =
    locale === "pt-BR" ? "CELULAR DA PLATEIA" : "AUDIENCE MOBILE";

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AmbientBackdrop
        accentColor={accentColor}
        secondaryColor={secondaryColor}
        intensity={isMascotRacer ? 0.24 : 0.16}
      />

      {/* Extra energetic terracotta + sage radial glow for Mascot Racer */}
      {isMascotRacer ? (
        <>
          <div
            style={{
              position: "absolute",
              top: "14%",
              left: "42%",
              width: 960,
              height: 620,
              marginLeft: -480,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${MEETSTACK_COLORS.terracotta}55 0%, ${MEETSTACK_COLORS.primary}22 45%, transparent 72%)`,
              opacity: 0.32 + racerPulse * 0.24,
              transform: `scale(${1 + racerPulse * 0.08})`,
              filter: "blur(72px)",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 46,
              right: 76,
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 16px",
              borderRadius: 999,
              backgroundColor: "rgba(29, 36, 32, 0.92)",
              border: `1.5px solid ${MEETSTACK_COLORS.terracotta}80`,
              boxShadow: `0 0 ${18 + racerPulse * 18}px ${MEETSTACK_COLORS.terracotta}44`,
              fontFamily: MEETSTACK_FONTS.mono,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.09em",
              color: MEETSTACK_COLORS.terracotta,
              zIndex: 12,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                backgroundColor: MEETSTACK_COLORS.terracotta,
                transform: `scale(${0.85 + racerPulse * 0.45})`,
                boxShadow: `0 0 12px ${MEETSTACK_COLORS.terracotta}`,
              }}
            />
            <span>
              {locale === "pt-BR" ? "ENERGIA AO VIVO" : "LIVE CROWD BOOST"}
            </span>
          </div>
        </>
      ) : null}

      {/* Main Layout Container — keeps bottom ~100px completely clear for subtitles */}
      <AbsoluteFill
        style={{
          padding: "44px 72px 104px 72px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 20,
        }}
      >
        {/* Top Kinetic Editorial Header */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            maxWidth: 1460,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 14,
              opacity: badgeSpring,
              transform: `translateY(${interpolate(badgeSpring, [0, 1], [12, 0])}px)`,
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 14px",
                borderRadius: 999,
                backgroundColor: "rgba(29, 36, 32, 0.92)",
                border: `1px solid ${accentColor}66`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.09em",
                color: accentColor,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  backgroundColor: accentColor,
                  boxShadow: `0 0 9px ${accentColor}`,
                }}
              />
              <span>{scene.badge}</span>
            </span>

            {scene.subline ? (
              <span
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  backgroundColor: "rgba(29, 36, 32, 0.65)",
                  border: `1px solid ${MEETSTACK_COLORS.border}`,
                  fontFamily: MEETSTACK_FONTS.sans,
                  fontSize: 15,
                  color: MEETSTACK_COLORS.muted,
                  opacity: sublineSpring,
                  transform: `translateX(${interpolate(sublineSpring, [0, 1], [12, 0])}px)`,
                }}
              >
                {scene.subline}
              </span>
            ) : null}
          </div>

          <KineticHeadline
            text={scene.headline}
            startFrame={4}
            staggerFrames={3}
            fontSize={48}
            lineHeight={1.08}
            textAlign="left"
            color={MEETSTACK_COLORS.foreground}
            maxWidth={1420}
          />
        </div>

        {/* Multi-perspective Composition: Stage BrowserFrame + Floating PhoneMockup */}
        <div
          style={{
            position: "relative",
            flex: 1,
            width: "100%",
            display: "flex",
            alignItems: "center",
          }}
        >
          {/* Left / Main Stage BrowserFrame with reveal mask */}
          <div
            style={{
              transform: `translateY(${stageTranslateY}px)`,
              clipPath: `inset(0% ${stageInsetRight}% ${stageInsetBottom}% 0% round 18px)`,
              opacity: interpolate(stageMaskProgress, [0, 0.35, 1], [0, 1, 1]),
            }}
          >
            <BrowserFrame
              url={stageUrl}
              accentColor={accentColor}
              width={1420}
              height={780}
              scale={stageZoom}
            >
              {stageClip.resolvedClipPath ? (
                <SmartVideo
                  clipName={stageClip.resolvedClipPath}
                  sceneDurationSec={scene.durationSec}
                  clipDurations={stageClip.resolvedDurations}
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
                  {scene.label} — Stage
                </div>
              )}
            </BrowserFrame>
          </div>

          {/* Right Floating PhoneMockup with spring slide-in from bottom-right */}
          {scene.mobileClip ? (
            <div
              style={{
                position: "absolute",
                right: 12,
                bottom: 0,
                zIndex: 8,
                opacity: phoneOpacity,
                transform: `translate(${phoneOffsetX}px, ${phoneOffsetY + phoneFloatY}px)`,
              }}
            >
              <PhoneMockup
                accentColor={accentColor}
                width={320}
                height={668}
                label={phoneLabel}
              >
                <SmartVideo
                  clipName={mobileClip.resolvedClipPath}
                  sceneDurationSec={scene.durationSec}
                  clipDurations={mobileClip.resolvedDurations}
                  availableClips={[]}
                />
              </PhoneMockup>
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
