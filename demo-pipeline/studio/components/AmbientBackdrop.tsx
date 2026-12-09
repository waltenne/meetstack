import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { MEETSTACK_COLORS } from "../theme";

interface AmbientBackdropProps {
  accentColor?: string;
  secondaryColor?: string;
  intensity?: number;
  showGrid?: boolean;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({
  accentColor = MEETSTACK_COLORS.primary,
  secondaryColor = MEETSTACK_COLORS.teal,
  intensity = 0.16,
  showGrid = true,
}) => {
  const frame = useCurrentFrame();
  const driftX = interpolate(frame, [0, 420], [-24, 24], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const driftY = interpolate(frame, [0, 420], [16, -16], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: MEETSTACK_COLORS.background,
        overflow: "hidden",
      }}
    >
      {/* Subtle architectural dot/grid texture */}
      {showGrid ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `linear-gradient(to right, rgba(168, 197, 174, 0.045) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(168, 197, 174, 0.045) 1px, transparent 1px)`,
            backgroundSize: "64px 64px",
            maskImage:
              "radial-gradient(ellipse 80% 75% at 50% 45%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.15) 75%, transparent 100%)",
          }}
        />
      ) : null}

      {/* Primary radial glow */}
      <div
        style={{
          position: "absolute",
          top: -220 + driftY,
          left: -140 + driftX,
          width: 1120,
          height: 1120,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${accentColor} 0%, transparent 68%)`,
          opacity: intensity,
          filter: "blur(90px)",
        }}
      />

      {/* Secondary radial glow */}
      <div
        style={{
          position: "absolute",
          bottom: -280 - driftY,
          right: -120 - driftX,
          width: 980,
          height: 980,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${secondaryColor} 0%, transparent 68%)`,
          opacity: intensity * 0.85,
          filter: "blur(95px)",
        }}
      />
    </AbsoluteFill>
  );
};
