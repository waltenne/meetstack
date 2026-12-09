import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../../theme";

interface KineticHeadlineProps {
  text: string;
  startFrame?: number;
  staggerFrames?: number;
  fontSize?: number;
  lineHeight?: number;
  color?: string;
  highlightLastWordColor?: string;
  textAlign?: "left" | "center";
  maxWidth?: number;
}

export const KineticHeadline: React.FC<KineticHeadlineProps> = ({
  text,
  startFrame = 4,
  staggerFrames = 4,
  fontSize = 68,
  lineHeight = 1.08,
  color = MEETSTACK_COLORS.foreground,
  highlightLastWordColor,
  textAlign = "center",
  maxWidth,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.trim().split(/\s+/).filter(Boolean);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: textAlign === "center" ? "center" : "flex-start",
        alignItems: "baseline",
        columnGap: Math.round(fontSize * 0.26),
        rowGap: Math.round(fontSize * 0.08),
        maxWidth,
        fontFamily: MEETSTACK_FONTS.sans,
        fontSize,
        fontWeight: 700,
        letterSpacing: "-0.032em",
        lineHeight,
        textAlign,
      }}
    >
      {words.map((word, index) => {
        const wordFrame = Math.max(
          0,
          frame - (startFrame + index * staggerFrames),
        );
        const progress = spring({
          frame: wordFrame,
          fps,
          config: { damping: 18, stiffness: 170, mass: 0.85 },
        });
        const y = interpolate(progress, [0, 1], [30, 0]);
        const opacity = interpolate(progress, [0, 0.75, 1], [0, 1, 1]);
        const isLast = index === words.length - 1;

        return (
          <span
            key={`${word}-${index}`}
            style={{
              display: "inline-block",
              overflow: "hidden",
              paddingBottom: 6,
              marginBottom: -6,
            }}
          >
            <span
              style={{
                display: "inline-block",
                transform: `translateY(${y}px)`,
                opacity,
                color:
                  isLast && highlightLastWordColor
                    ? highlightLastWordColor
                    : color,
              }}
            >
              {word}
            </span>
          </span>
        );
      })}
    </div>
  );
};
