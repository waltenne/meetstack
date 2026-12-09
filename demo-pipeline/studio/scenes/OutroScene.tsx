import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../components/AmbientBackdrop";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../theme";
import { COPY, type ShowcaseLocale } from "../types";

interface OutroSceneProps {
  locale: ShowcaseLocale;
}

export const OutroScene: React.FC<OutroSceneProps> = ({ locale }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoSpring = spring({
    fps,
    frame,
    config: { damping: 18, stiffness: 120, mass: 0.9 },
    durationInFrames: Math.round(fps * 0.9),
  });

  const headlineSpring = spring({
    fps,
    frame: Math.max(0, frame - Math.round(fps * 0.2)),
    config: { damping: 18, stiffness: 115, mass: 0.85 },
    durationInFrames: Math.round(fps * 0.9),
  });

  const badgeSpring = spring({
    fps,
    frame: Math.max(0, frame - Math.round(fps * 0.45)),
    config: { damping: 20, stiffness: 110, mass: 0.9 },
    durationInFrames: Math.round(fps * 0.9),
  });

  const logoScale = interpolate(logoSpring, [0, 1], [0.82, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const headlineY = interpolate(headlineSpring, [0, 1], [22, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const badgeY = interpolate(badgeSpring, [0, 1], [16, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <AmbientBackdrop
        accentColor={MEETSTACK_COLORS.primary}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.2}
        showGrid
      />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 30,
          padding: 64,
        }}
      >
        {/* Official Logo */}
        <div
          style={{
            position: "relative",
            width: 148,
            height: 148,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: logoSpring,
            transform: `scale(${logoScale})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: -44,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${MEETSTACK_COLORS.primary}40 0%, ${MEETSTACK_COLORS.teal}1F 48%, transparent 72%)`,
              filter: "blur(26px)",
            }}
          />
          <div
            style={{
              position: "relative",
              width: 136,
              height: 136,
              borderRadius: 30,
              backgroundColor: "rgba(29, 36, 32, 0.78)",
              border: `1.5px solid ${MEETSTACK_COLORS.border}`,
              boxShadow: "0 20px 56px rgba(0, 0, 0, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 14,
              boxSizing: "border-box",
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
        </div>

        {/* Closing Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
            textAlign: "center",
            opacity: headlineSpring,
            transform: `translateY(${headlineY}px)`,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontFamily: MEETSTACK_FONTS.sans,
              fontSize: 72,
              fontWeight: 700,
              color: MEETSTACK_COLORS.foreground,
              letterSpacing: "-0.03em",
              lineHeight: 1.08,
            }}
          >
            {COPY.outro.headline[locale]}
          </h1>

          <p
            style={{
              margin: 0,
              fontFamily: MEETSTACK_FONTS.sans,
              fontSize: 26,
              fontWeight: 400,
              color: MEETSTACK_COLORS.muted,
              letterSpacing: "0.01em",
            }}
          >
            {COPY.outro.subtitle}
          </p>
        </div>

        {/* Repository Badge */}
        <div
          style={{
            marginTop: 10,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "14px 28px",
            borderRadius: 999,
            backgroundColor: MEETSTACK_COLORS.surface,
            border: `1.5px solid ${MEETSTACK_COLORS.primary}66`,
            boxShadow: `0 16px 40px rgba(0, 0, 0, 0.45), 0 0 32px ${MEETSTACK_COLORS.primary}1F`,
            fontFamily: MEETSTACK_FONTS.mono,
            fontSize: 22,
            fontWeight: 600,
            color: MEETSTACK_COLORS.primary,
            opacity: badgeSpring,
            transform: `translateY(${badgeY}px)`,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: MEETSTACK_COLORS.primary,
              boxShadow: `0 0 12px ${MEETSTACK_COLORS.primary}`,
            }}
          />
          <span>{COPY.outro.repo}</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
