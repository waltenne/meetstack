import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { type ExplainerThumbnailProps } from "./explainer/types";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "./theme";

export const MeetStackExplainerThumbnail: React.FC<ExplainerThumbnailProps> = ({
  locale,
  title,
  tagline,
  subtitle,
  pillars,
  previewImage,
}) => {
  const languageBadge = locale === "pt-BR" ? "PT-BR" : "EN-US";
  const hasPreview =
    typeof previewImage === "string" && previewImage.trim().length > 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: MEETSTACK_COLORS.background,
        overflow: "hidden",
        padding: "52px 58px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 44,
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
            "radial-gradient(ellipse 86% 86% at 45% 50%, rgba(0,0,0,0.92) 0%, transparent 100%)",
        }}
      />

      {/* Ambient sage & teal glows */}
      <div
        style={{
          position: "absolute",
          top: -170,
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
          bottom: -210,
          right: -110,
          width: 660,
          height: 660,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${MEETSTACK_COLORS.teal}33 0%, transparent 70%)`,
          filter: "blur(72px)",
        }}
      />

      {/* Top accent bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background: `linear-gradient(90deg, ${MEETSTACK_COLORS.primary} 0%, ${MEETSTACK_COLORS.teal} 60%, ${MEETSTACK_COLORS.terracotta} 100%)`,
        }}
      />

      {/* Left Column: Brand identity & editorial headline */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: 515,
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 19,
              backgroundColor: MEETSTACK_COLORS.surface,
              border: `1.5px solid ${MEETSTACK_COLORS.border}`,
              padding: 10,
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 14px 34px rgba(0, 0, 0, 0.48)",
            }}
          >
            <Img
              src={staticFile("logo-512.png")}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                fontFamily: MEETSTACK_FONTS.sans,
                fontSize: 28,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: MEETSTACK_COLORS.foreground,
              }}
            >
              {title}
            </span>

            {/* Localized language badge */}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 12px",
                borderRadius: 999,
                backgroundColor: "rgba(29, 36, 32, 0.94)",
                border: `1px solid ${MEETSTACK_COLORS.primary}66`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.06em",
                color: MEETSTACK_COLORS.primary,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: MEETSTACK_COLORS.primary,
                }}
              />
              <span>{languageBadge}</span>
            </span>
          </div>
        </div>

        {/* Bold editorial headline */}
        <h1
          style={{
            margin: 0,
            fontFamily: MEETSTACK_FONTS.sans,
            fontSize: 54,
            fontWeight: 700,
            color: MEETSTACK_COLORS.foreground,
            letterSpacing: "-0.035em",
            lineHeight: 1.06,
          }}
        >
          {tagline}
        </h1>

        {/* Subtitle */}
        <p
          style={{
            margin: 0,
            fontFamily: MEETSTACK_FONTS.sans,
            fontSize: 19,
            lineHeight: 1.45,
            color: MEETSTACK_COLORS.muted,
          }}
        >
          {subtitle}
        </p>

        {/* Value pills */}
        <div
          style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}
        >
          {pillars.map((pillar, idx) => {
            const dotColor =
              idx === 0
                ? MEETSTACK_COLORS.primary
                : idx === 1
                  ? MEETSTACK_COLORS.teal
                  : MEETSTACK_COLORS.terracotta;
            return (
              <span
                key={`${pillar}-${idx}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 999,
                  backgroundColor: "rgba(29, 36, 32, 0.92)",
                  border: `1px solid ${MEETSTACK_COLORS.border}`,
                  fontFamily: MEETSTACK_FONTS.mono,
                  fontSize: 13,
                  fontWeight: 600,
                  color: MEETSTACK_COLORS.foreground,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    backgroundColor: dotColor,
                  }}
                />
                <span>{pillar}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Right Column: Framed localized Dashboard preview + translucent sage Play badge */}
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
            position: "relative",
            width: 615,
            height: 416,
            borderRadius: 18,
            backgroundColor: MEETSTACK_COLORS.surface,
            border: `1.5px solid ${MEETSTACK_COLORS.border}`,
            boxShadow: `0 32px 74px rgba(0, 0, 0, 0.68), 0 0 54px ${MEETSTACK_COLORS.primary}20`,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Mini browser top chrome */}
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
            <span
              style={{
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 10,
                fontWeight: 700,
                color: MEETSTACK_COLORS.primary,
              }}
            >
              {languageBadge}
            </span>
          </div>

          {/* Dashboard screenshot or fallback */}
          <div
            style={{
              flex: 1,
              position: "relative",
              backgroundColor: MEETSTACK_COLORS.background,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {hasPreview ? (
              <Img
                src={staticFile(previewImage)}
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

            {/* Subtle dark vignette for Play button contrast */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(circle at 50% 50%, rgba(17, 21, 19, 0.45) 0%, rgba(17, 21, 19, 0.14) 55%, rgba(17, 21, 19, 0.32) 100%)",
              }}
            />

            {/* Clean translucent sage Play button badge overlay */}
            <div
              style={{
                position: "absolute",
                width: 92,
                height: 92,
                borderRadius: "50%",
                backgroundColor: "rgba(168, 197, 174, 0.24)",
                border: `2px solid ${MEETSTACK_COLORS.primary}`,
                boxShadow: `0 18px 44px rgba(0, 0, 0, 0.6), 0 0 36px ${MEETSTACK_COLORS.primary}55`,
                backdropFilter: "blur(8px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill={MEETSTACK_COLORS.foreground}
                style={{ marginLeft: 4 }}
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.08-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
