import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

interface SceneEnvelopeProps {
  durationInFrames: number;
  fadeFrames?: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
  children: React.ReactNode;
}

export const SceneEnvelope: React.FC<SceneEnvelopeProps> = ({
  durationInFrames,
  fadeFrames = 12,
  fadeIn = true,
  fadeOut = true,
  children,
}) => {
  const frame = useCurrentFrame();
  const safeFade = Math.min(
    fadeFrames,
    Math.max(1, Math.floor(durationInFrames / 3)),
  );

  const enterOpacity = fadeIn
    ? interpolate(frame, [0, safeFade], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  const exitStart = Math.max(safeFade, durationInFrames - safeFade);
  const exitOpacity = fadeOut
    ? interpolate(frame, [exitStart, durationInFrames], [1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  const opacity = Math.min(enterOpacity, exitOpacity);

  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};
