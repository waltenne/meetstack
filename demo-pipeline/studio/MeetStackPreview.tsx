import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "./theme";
import { COPY, type PreviewInputProps } from "./types";

export const MeetStackPreview: React.FC<PreviewInputProps> = ({
  locale,
  hasDashboardScreenshot,
  version,
}) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: MEETSTACK_COLORS.background,
        overflow: "hidden",
        padding: "54px 60px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 48,
      }}
    >
      {/* Subtle architectural grid */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `linear-gradient(to right, rgba(168, 197, 174, 0.05) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(168, 197, 174, 0.05) 1px, transparent 1px)`,
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 85% 85% at 45% 50%, rgba(0,0,0,0.9) 0%, transparent 100%)",
        }}
      />

      {/* Ambient sage & teal glows */}
      <div
        style={{
          position: "absolute",
          top: -160,
          left: -120,
          width: 680,
          height: 680,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${MEETSTACK_COLORS.primary}38 0%, transparent 70%)`,
          filter: "blur(64px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -200,
          right: -100,
          width: 640,
          height: 640,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${MEETSTACK_COLORS.teal}33 0%, transparent 70%)`,
          filter: "blur(70px)",
        }}
      />

      {/* Left Column: Brand identity & copy */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: 500,
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 78,
              height: 78,
              borderRadius: 20,
              backgroundColor: MEETSTACK_COLORS.surface,
              border: `1.5px solid ${MEETSTACK_COLORS.border}`,
              padding: 10,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
            }}
          >
            <Img
              src={staticFile("logo-512.png")}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              borderRadius: 999,
              backgroundColor: MEETSTACK_COLORS.surface,
              border: `1px solid ${MEETSTACK_COLORS.primary}55`,
              fontFamily: MEETSTACK_FONTS.mono,
              fontSize: 14,
              fontWeight: 600,
              color: MEETSTACK_COLORS.primary,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                backgroundColor: MEETSTACK_COLORS.primary,
              }}
            />
            <span>MeetStack {version}</span>
          </div>
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: MEETSTACK_FONTS.sans,
            fontSize: 56,
            fontWeight: 700,
            color: MEETSTACK_COLORS.foreground,
            letterSpacing: "-0.035em",
            lineHeight: 1.06,
          }}
        >
          {COPY.intro.tagline[locale]}
        </h1>

        <p
          style={{
            margin: 0,
            fontFamily: MEETSTACK_FONTS.sans,
            fontSize: 20,
            lineHeight: 1.45,
            color: MEETSTACK_COLORS.muted,
          }}
        >
          {COPY.preview.tagline[locale]}
        </p>

        {/* Feature pills */}
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}
        >
          {COPY.preview.pills.map((pill) => (
            <span
              key={pill}
              style={{
                padding: "7px 14px",
                borderRadius: 999,
                backgroundColor: "rgba(29, 36, 32, 0.9)",
                border: `1px solid ${MEETSTACK_COLORS.border}`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 13,
                color: MEETSTACK_COLORS.foreground,
              }}
            >
              {pill}
            </span>
          ))}
        </div>
      </div>

      {/* Right Column: Crisp platform preview */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          flex: 1,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <div
          style={{
            width: 620,
            height: 410,
            borderRadius: 18,
            backgroundColor: MEETSTACK_COLORS.surface,
            border: `1.5px solid ${MEETSTACK_COLORS.border}`,
            boxShadow: `0 32px 72px rgba(0, 0, 0, 0.65), 0 0 48px ${MEETSTACK_COLORS.primary}1A`,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Mini browser top bar */}
          <div
            style={{
              height: 34,
              padding: "0 14px",
              backgroundColor: "#171D1A",
              borderBottom: `1px solid ${MEETSTACK_COLORS.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexShrink: 0,
            }}
          >
            <div style={{ display: "flex", gap: 6 }}>
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: "rgba(212, 161, 138, 0.6)",
                }}
              />
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: "rgba(168, 197, 174, 0.5)",
                }}
              />
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: "rgba(94, 158, 141, 0.55)",
                }}
              />
            </div>
            <span
              style={{
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 11,
                color: MEETSTACK_COLORS.muted,
              }}
            >
              meetstack.local/dashboard
            </span>
            <span style={{ width: 24 }} />
          </div>

          {/* Screenshot or clean platform card fallback */}
          <div
            style={{
              flex: 1,
              position: "relative",
              backgroundColor: MEETSTACK_COLORS.background,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {hasDashboardScreenshot ? (
              <Img
                src={staticFile("dashboard.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "top center",
                }}
              />
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 14,
                  padding: 28,
                }}
              >
                <Img
                  src={staticFile("logo-512.png")}
                  style={{ width: 92, height: 92, objectFit: "contain" }}
                />
                <span
                  style={{
                    fontFamily: MEETSTACK_FONTS.mono,
                    fontSize: 15,
                    color: MEETSTACK_COLORS.primary,
                  }}
                >
                  github.com/waltenne/meetstack
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
