import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../../components/AmbientBackdrop";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../../theme";
import { KineticHeadline } from "../components/KineticText";
import { type ExplainerTimelineScene } from "../types";

interface OutroSceneProps {
  scene: ExplainerTimelineScene;
  locale: "pt-BR" | "en-US";
  tagline: string;
  cta: string;
  repoUrl: string;
  pillars: [string, string, string];
}

const PILLAR_META: Array<{
  accent: string;
  tag: string;
  description: { "en-US": string; "pt-BR": string };
}> = [
  {
    accent: MEETSTACK_COLORS.primary,
    tag: "01",
    description: {
      "en-US": "Inspectable, extensible, and free from vendor lock-in.",
      "pt-BR": "Transparente, extensível e livre de aprisionamento.",
    },
  },
  {
    accent: MEETSTACK_COLORS.teal,
    tag: "02",
    description: {
      "en-US": "Run on your own infrastructure with full data ownership.",
      "pt-BR": "Rode na sua infraestrutura com controle total dos dados.",
    },
  },
  {
    accent: MEETSTACK_COLORS.terracotta,
    tag: "03",
    description: {
      "en-US": "Resilient on stage even when venue Wi-Fi drops.",
      "pt-BR": "Resiliente no palco mesmo quando o Wi-Fi do evento cai.",
    },
  },
];

export const OutroScene: React.FC<OutroSceneProps> = ({
  scene,
  locale,
  tagline,
  cta,
  repoUrl,
  pillars,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(120, scene.durationFrames);

  // First half: 3-column value pillar cards + subline
  // Second half: Centered official logo + tagline + cta + repo pill
  const splitFrame = Math.round(totalFrames * 0.5);
  const crossfadeFrames = Math.min(
    22,
    Math.max(12, Math.round(totalFrames * 0.08)),
  );

  const transitionProgress = interpolate(
    frame,
    [splitFrame - crossfadeFrames / 2, splitFrame + crossfadeFrames / 2],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    },
  );

  // Phase 1 animations
  const phase1Opacity = interpolate(transitionProgress, [0, 1], [1, 0]);
  const phase1TranslateY = interpolate(transitionProgress, [0, 1], [0, -28]);

  const badgeSpring = spring({
    frame: Math.max(0, frame - 2),
    fps,
    config: { damping: 18, stiffness: 160 },
  });
  const sublineSpring = spring({
    frame: Math.max(0, frame - 26),
    fps,
    config: { damping: 18, stiffness: 125 },
  });

  // Phase 2 animations
  const phase2Start = Math.max(0, splitFrame - Math.round(crossfadeFrames / 2));
  const phase2LocalFrame = Math.max(0, frame - phase2Start);
  const logoSpring = spring({
    frame: Math.max(0, phase2LocalFrame - 2),
    fps,
    config: { damping: 16, stiffness: 130 },
  });
  const ctaSpring = spring({
    frame: Math.max(0, phase2LocalFrame - 18),
    fps,
    config: { damping: 18, stiffness: 130 },
  });
  const repoSpring = spring({
    frame: Math.max(0, phase2LocalFrame - 28),
    fps,
    config: { damping: 18, stiffness: 130 },
  });

  const phase2Opacity = interpolate(transitionProgress, [0, 1], [0, 1]);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AmbientBackdrop
        accentColor={MEETSTACK_COLORS.primary}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.22}
      />

      {/* FIRST HALF: 3-Column Value Pillars + Subline */}
      {phase1Opacity > 0.01 ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            padding: "60px 100px 115px 100px",
            boxSizing: "border-box",
            opacity: phase1Opacity,
            transform: `translateY(${phase1TranslateY}px)`,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 1520,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 44,
            }}
          >
            {/* Top pill */}
            <div
              style={{
                opacity: badgeSpring,
                transform: `translateY(${interpolate(badgeSpring, [0, 1], [14, 0])}px)`,
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 18px",
                borderRadius: 999,
                backgroundColor: "rgba(29, 36, 32, 0.9)",
                border: `1px solid ${MEETSTACK_COLORS.primary}55`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.1em",
                color: MEETSTACK_COLORS.primary,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  backgroundColor: MEETSTACK_COLORS.primary,
                  boxShadow: `0 0 10px ${MEETSTACK_COLORS.primary}`,
                }}
              />
              <span>{scene.badge}</span>
            </div>

            {/* 3-Column Pillar Cards */}
            <div
              style={{
                width: "100%",
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 28,
              }}
            >
              {pillars.map((pillarTitle, idx) => {
                const meta = PILLAR_META[idx] ?? PILLAR_META[0];
                const cardSpring = spring({
                  frame: Math.max(0, frame - (8 + idx * 8)),
                  fps,
                  config: { damping: 16, stiffness: 130, mass: 0.9 },
                });
                const cardY = interpolate(cardSpring, [0, 1], [44, 0]);
                const cardScale = interpolate(cardSpring, [0, 1], [0.94, 1]);

                return (
                  <div
                    key={`${pillarTitle}-${idx}`}
                    style={{
                      opacity: cardSpring,
                      transform: `translateY(${cardY}px) scale(${cardScale})`,
                      backgroundColor: "rgba(29, 36, 32, 0.88)",
                      border: `1.5px solid ${MEETSTACK_COLORS.border}`,
                      borderRadius: 24,
                      padding: "36px 34px",
                      boxSizing: "border-box",
                      display: "flex",
                      flexDirection: "column",
                      gap: 18,
                      boxShadow: `0 24px 64px rgba(0, 0, 0, 0.48), 0 0 36px ${meta.accent}12`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span
                        style={{
                          fontFamily: MEETSTACK_FONTS.mono,
                          fontSize: 14,
                          fontWeight: 700,
                          color: meta.accent,
                          padding: "5px 12px",
                          borderRadius: 999,
                          backgroundColor: `${meta.accent}18`,
                          border: `1px solid ${meta.accent}44`,
                        }}
                      >
                        {meta.tag}
                      </span>
                      <span
                        style={{
                          width: 44,
                          height: 4,
                          borderRadius: 999,
                          backgroundColor: meta.accent,
                          opacity: 0.85,
                        }}
                      />
                    </div>

                    <div
                      style={{
                        fontFamily: MEETSTACK_FONTS.sans,
                        fontSize: 38,
                        fontWeight: 700,
                        letterSpacing: "-0.025em",
                        color: MEETSTACK_COLORS.foreground,
                      }}
                    >
                      {pillarTitle}
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontFamily: MEETSTACK_FONTS.sans,
                        fontSize: 20,
                        lineHeight: 1.45,
                        color: MEETSTACK_COLORS.muted,
                      }}
                    >
                      {meta.description[locale]}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Subline */}
            {scene.subline ? (
              <p
                style={{
                  margin: 0,
                  maxWidth: 1020,
                  textAlign: "center",
                  fontFamily: MEETSTACK_FONTS.sans,
                  fontSize: 30,
                  fontWeight: 500,
                  lineHeight: 1.35,
                  color: MEETSTACK_COLORS.foreground,
                  opacity: sublineSpring,
                  transform: `translateY(${interpolate(sublineSpring, [0, 1], [18, 0])}px)`,
                }}
              >
                {scene.subline}
              </p>
            ) : null}
          </div>
        </AbsoluteFill>
      ) : null}

      {/* SECOND HALF: Centered Brand Outro + Tagline + CTA + Repo Pill */}
      {phase2Opacity > 0.01 ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            padding: "40px 120px 110px 120px",
            boxSizing: "border-box",
            opacity: phase2Opacity,
          }}
        >
          {/* Soft concentric brand aura */}
          <div
            style={{
              position: "absolute",
              width: 680,
              height: 680,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${MEETSTACK_COLORS.primary}28 0%, ${MEETSTACK_COLORS.teal}12 45%, transparent 72%)`,
              filter: "blur(56px)",
              pointerEvents: "none",
            }}
          />

          <div
            style={{
              position: "relative",
              zIndex: 2,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 26,
              maxWidth: 1120,
            }}
          >
            {/* Official Logo */}
            <div
              style={{
                width: 148,
                height: 148,
                borderRadius: 36,
                backgroundColor: MEETSTACK_COLORS.surface,
                border: `2px solid ${MEETSTACK_COLORS.primary}66`,
                padding: 20,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: `scale(${interpolate(logoSpring, [0, 1], [0.72, 1])})`,
                opacity: logoSpring,
                boxShadow: `0 28px 72px rgba(0, 0, 0, 0.62), 0 0 64px ${MEETSTACK_COLORS.primary}34`,
              }}
            >
              <Img
                src={staticFile("logo-512.png")}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>

            {/* Bold Tagline */}
            <KineticHeadline
              text={tagline}
              startFrame={phase2Start + 6}
              staggerFrames={4}
              fontSize={72}
              lineHeight={1.08}
              color={MEETSTACK_COLORS.foreground}
              highlightLastWordColor={MEETSTACK_COLORS.primary}
              maxWidth={1060}
            />

            {/* CTA */}
            <p
              style={{
                margin: 0,
                textAlign: "center",
                fontFamily: MEETSTACK_FONTS.sans,
                fontSize: 25,
                fontWeight: 500,
                color: MEETSTACK_COLORS.muted,
                opacity: ctaSpring,
                transform: `translateY(${interpolate(ctaSpring, [0, 1], [16, 0])}px)`,
              }}
            >
              {cta}
            </p>

            {/* Monospace Repo Pill */}
            <div
              style={{
                marginTop: 8,
                opacity: repoSpring,
                transform: `translateY(${interpolate(repoSpring, [0, 1], [16, 0])}px)`,
                display: "inline-flex",
                alignItems: "center",
                gap: 12,
                padding: "14px 28px",
                borderRadius: 999,
                backgroundColor: MEETSTACK_COLORS.surface,
                border: `1.5px solid ${MEETSTACK_COLORS.primary}66`,
                boxShadow: `0 18px 46px rgba(0, 0, 0, 0.5), 0 0 32px ${MEETSTACK_COLORS.primary}20`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 22,
                fontWeight: 600,
                color: MEETSTACK_COLORS.primary,
                letterSpacing: "0.01em",
              }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: MEETSTACK_COLORS.primary,
                  boxShadow: `0 0 10px ${MEETSTACK_COLORS.primary}`,
                }}
              />
              <span>{repoUrl}</span>
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
