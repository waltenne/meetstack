import React from "react";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../theme";

interface PhoneMockupProps {
  accentColor?: string;
  width?: number;
  height?: number;
  label?: string;
  children: React.ReactNode;
}

export const PhoneMockup: React.FC<PhoneMockupProps> = ({
  accentColor = MEETSTACK_COLORS.primary,
  width = 336,
  height = 708,
  label = "AUDIENCE VIEW",
  children,
}) => {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      <div
        style={{
          width,
          height,
          borderRadius: 46,
          padding: 11,
          backgroundColor: "#141916",
          border: `2px solid ${MEETSTACK_COLORS.border}`,
          boxShadow: `0 36px 80px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(241, 243, 238, 0.08), 0 0 42px ${accentColor}26`,
          position: "relative",
          boxSizing: "border-box",
        }}
      >
        {/* Dynamic island pill */}
        <div
          style={{
            position: "absolute",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            width: 86,
            height: 22,
            borderRadius: 999,
            backgroundColor: "#0B0E0C",
            border: "1px solid rgba(255,255,255,0.06)",
            zIndex: 10,
          }}
        />

        {/* Inner screen */}
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: 36,
            overflow: "hidden",
            backgroundColor: MEETSTACK_COLORS.background,
            position: "relative",
          }}
        >
          {children}
        </div>
      </div>

      {/* Subtle caption under phone */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          padding: "5px 12px",
          borderRadius: 999,
          backgroundColor: "rgba(29, 36, 32, 0.9)",
          border: `1px solid ${MEETSTACK_COLORS.border}`,
          fontFamily: MEETSTACK_FONTS.mono,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.08em",
          color: MEETSTACK_COLORS.muted,
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            backgroundColor: accentColor,
          }}
        />
        <span>{label}</span>
      </div>
    </div>
  );
};
