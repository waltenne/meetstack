import React from "react";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../theme";

interface BrowserFrameProps {
  url: string;
  accentColor?: string;
  width: number;
  height: number;
  scale?: number;
  children: React.ReactNode;
}

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  url,
  accentColor = MEETSTACK_COLORS.primary,
  width,
  height,
  scale = 1,
  children,
}) => {
  const chromeHeight = 40;
  const contentHeight = height - chromeHeight;

  return (
    <div
      style={{
        width,
        height,
        borderRadius: 18,
        backgroundColor: MEETSTACK_COLORS.surface,
        border: `1.5px solid ${MEETSTACK_COLORS.border}`,
        boxShadow: `0 32px 90px rgba(0, 0, 0, 0.62), 0 0 0 1px rgba(241, 243, 238, 0.04), 0 0 60px ${accentColor}14`,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top browser chrome */}
      <div
        style={{
          height: chromeHeight,
          padding: "0 18px",
          backgroundColor: "#171D1A",
          borderBottom: `1px solid ${MEETSTACK_COLORS.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        {/* Window dots */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: "50%",
              backgroundColor: "rgba(212, 161, 138, 0.55)",
            }}
          />
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: "50%",
              backgroundColor: "rgba(168, 197, 174, 0.45)",
            }}
          />
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: "50%",
              backgroundColor: "rgba(94, 158, 141, 0.5)",
            }}
          />
        </div>

        {/* URL pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "4px 16px",
            borderRadius: 999,
            backgroundColor: MEETSTACK_COLORS.background,
            border: `1px solid ${MEETSTACK_COLORS.border}`,
            fontFamily: MEETSTACK_FONTS.mono,
            fontSize: 13,
            color: MEETSTACK_COLORS.muted,
            letterSpacing: "0.01em",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              backgroundColor: accentColor,
              boxShadow: `0 0 8px ${accentColor}`,
            }}
          />
          <span>{url}</span>
        </div>

        {/* Right spacer for balance */}
        <div
          style={{
            width: 54,
            display: "flex",
            justifyContent: "flex-end",
            fontFamily: MEETSTACK_FONTS.mono,
            fontSize: 11,
            color: MEETSTACK_COLORS.muted,
            opacity: 0.7,
          }}
        >
          LIVE
        </div>
      </div>

      {/* Viewport content with subtle zoom */}
      <div
        style={{
          width: "100%",
          height: contentHeight,
          overflow: "hidden",
          position: "relative",
          backgroundColor: MEETSTACK_COLORS.background,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            transform: `scale(${scale})`,
            transformOrigin: "center center",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
