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

interface IntroSceneProps {
  locale: ShowcaseLocale;
}

export const IntroScene: React.FC<IntroSceneProps> = ({ locale }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoSpring = spring({
    fps,
    frame,
    config: { damping: 16, stiffness: 120, mass: 0.9 },
    durationInFrames: Math.round(fps * 1.1),
  });

  const titleSpring = spring({
    fps,
    frame: Math.max(0, frame - Math.round(fps * 0.22)),
    config: { damping: 18, stiffness: 120, mass: 0.85 },
    durationInFrames: Math.round(fps * 0.9),
  });

  const taglineSpring = spring({
    fps,
    frame: Math.max(0, frame - Math.round(fps * 0.45)),
    config: { damping: 20, stiffness: 110, mass: 0.9 },
    durationInFrames: Math.round(fps * 0.9),
  });

  const logoScale = interpolate(logoSpring, [0, 1], [0.76, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const logoOpacity = interpolate(logoSpring, [0, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const glowPulse = interpolate(frame, [0, Math.round(fps * 4)], [0.88, 1.08], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const titleY = interpolate(titleSpring, [0, 1], [24, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const taglineY = interpolate(taglineSpring, [0, 1], [18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <AmbientBackdrop
        accentColor={MEETSTACK_COLORS.primary}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.2}
      />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 28,
        }}
      >
        {/* Logo container with subtle sage/teal radial glow */}
        <div
          style={{
            position: "relative",
            width: 196,
            height: 196,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: logoOpacity,
            transform: `scale(${logoScale})`,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: -52,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${MEETSTACK_COLORS.primary}44 0%, ${MEETSTACK_COLORS.teal}22 45%, transparent 72%)`,
              filter: "blur(28px)",
              transform: `scale(${glowPulse})`,
            }}
          />
          <div
            style={{
              position: "relative",
              width: 176,
              height: 176,
              borderRadius: 38,
              backgroundColor: "rgba(29, 36, 32, 0.72)",
              border: `1.5px solid ${MEETSTACK_COLORS.border}`,
              boxShadow: "0 24px 64px rgba(0, 0, 0, 0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 18,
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

        {/* Brand Wordmark */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontFamily: MEETSTACK_FONTS.sans,
              fontSize: 88,
              fontWeight: 700,
              color: MEETSTACK_COLORS.foreground,
              letterSpacing: "-0.035em",
              lineHeight: 1,
              opacity: titleSpring,
              transform: `translateY(${titleY}px)`,
            }}
          >
            {COPY.intro.title}
          </h1>

          {/* Tagline */}
          <p
            style={{
              margin: 0,
              fontFamily: MEETSTACK_FONTS.mono,
              fontSize: 26,
              fontWeight: 500,
              color: MEETSTACK_COLORS.primary,
              letterSpacing: "0.02em",
              opacity: taglineSpring,
              transform: `translateY(${taglineY}px)`,
            }}
          >
            {COPY.intro.tagline[locale]}
          </p>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
