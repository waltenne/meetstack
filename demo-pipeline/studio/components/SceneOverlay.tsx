import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../theme";

interface SceneOverlayProps {
  badge: string;
  headline: string;
  accentColor?: string;
}

export const SceneOverlay: React.FC<SceneOverlayProps> = ({
  badge,
  headline,
  accentColor = MEETSTACK_COLORS.primary,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entrance = spring({
    fps,
    frame,
    config: { damping: 20, stiffness: 130, mass: 0.8 },
    durationInFrames: Math.round(fps * 0.8),
  });

  const translateY = interpolate(entrance, [0, 1], [18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const opacity = interpolate(entrance, [0, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        opacity,
        transform: `translateY(${translateY}px)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* Module Badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            padding: "8px 16px",
            borderRadius: 999,
            backgroundColor: "rgba(29, 36, 32, 0.92)",
            border: `1px solid ${accentColor}55`,
            boxShadow: `0 6px 24px rgba(0,0,0,0.35), 0 0 20px ${accentColor}18`,
            fontFamily: MEETSTACK_FONTS.mono,
            fontSize: 15,
            fontWeight: 600,
            color: accentColor,
            letterSpacing: "0.02em",
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              backgroundColor: accentColor,
              boxShadow: `0 0 10px ${accentColor}`,
            }}
          />
          <span>{badge}</span>
        </div>

        {/* Crisp Headline */}
        <h2
          style={{
            margin: 0,
            fontFamily: MEETSTACK_FONTS.sans,
            fontSize: 34,
            fontWeight: 600,
            color: MEETSTACK_COLORS.foreground,
            letterSpacing: "-0.02em",
            lineHeight: 1.15,
          }}
        >
          {headline}
        </h2>
      </div>

      {/* Subtle brand watermark */}
      <div
        style={{
          fontFamily: MEETSTACK_FONTS.mono,
          fontSize: 13,
          color: MEETSTACK_COLORS.muted,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          opacity: 0.75,
        }}
      >
        MeetStack
      </div>
    </div>
  );
};
