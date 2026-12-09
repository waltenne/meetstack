import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AmbientBackdrop } from "../../components/AmbientBackdrop";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../../theme";
import { KineticHeadline } from "../components/KineticText";
import { resolveAccentColor, type ExplainerTimelineScene } from "../types";

interface ProblemSceneProps {
  scene: ExplainerTimelineScene;
  locale: "pt-BR" | "en-US";
}

interface FloatingToolChip {
  id: string;
  label: { "en-US": string; "pt-BR": string };
  baseX: number; // offset from center
  baseY: number; // offset from center
  driftX: number;
  driftY: number;
  rotation: number;
  delay: number;
  dotColor: string;
}

const FRAGMENTED_CHIPS: FloatingToolChip[] = [
  {
    id: "slides",
    label: { "en-US": "Slides", "pt-BR": "Slides" },
    baseX: -620,
    baseY: -250,
    driftX: -28,
    driftY: -18,
    rotation: -5,
    delay: 8,
    dotColor: MEETSTACK_COLORS.terracotta,
  },
  {
    id: "forms",
    label: { "en-US": "Forms", "pt-BR": "Formulários" },
    baseX: 600,
    baseY: -240,
    driftX: 30,
    driftY: -22,
    rotation: 4.5,
    delay: 14,
    dotColor: MEETSTACK_COLORS.teal,
  },
  {
    id: "spreadsheets",
    label: { "en-US": "Spreadsheets", "pt-BR": "Planilhas" },
    baseX: -690,
    baseY: 40,
    driftX: -34,
    driftY: 16,
    rotation: 3.5,
    delay: 20,
    dotColor: MEETSTACK_COLORS.primary,
  },
  {
    id: "links",
    label: { "en-US": "Links", "pt-BR": "Links" },
    baseX: 685,
    baseY: 50,
    driftX: 32,
    driftY: 18,
    rotation: -4,
    delay: 24,
    dotColor: MEETSTACK_COLORS.terracotta,
  },
  {
    id: "qr",
    label: { "en-US": "QR Codes", "pt-BR": "QR Codes" },
    baseX: -480,
    baseY: 255,
    driftX: -26,
    driftY: 22,
    rotation: -3,
    delay: 28,
    dotColor: MEETSTACK_COLORS.teal,
  },
  {
    id: "raffles",
    label: { "en-US": "Raffles", "pt-BR": "Sorteios" },
    baseX: 495,
    baseY: 245,
    driftX: 28,
    driftY: 20,
    rotation: 4,
    delay: 32,
    dotColor: MEETSTACK_COLORS.primary,
  },
];

export const ProblemScene: React.FC<ProblemSceneProps> = ({
  scene,
  locale,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(60, scene.durationFrames);
  const accentColor = resolveAccentColor(scene.accent);

  // Subtle terracotta ambient pulse
  const pulsePhase = Math.sin((frame / fps) * 2.4);
  const pulseScale = 1 + pulsePhase * 0.06;
  const pulseOpacity = 0.16 + (pulsePhase + 1) * 0.05;

  // Convergence window at the final ~22% of the scene (smoothly pulling chips into center)
  const convergeStart = Math.round(totalFrames * 0.74);
  const convergeEnd = Math.max(convergeStart + 18, totalFrames - 8);
  const convergeProgress = interpolate(
    frame,
    [convergeStart, convergeEnd],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    },
  );

  // Badge + subline entrance
  const badgeSpring = spring({
    frame: Math.max(0, frame - 2),
    fps,
    config: { damping: 20, stiffness: 160 },
  });
  const sublineSpring = spring({
    frame: Math.max(0, frame - 20),
    fps,
    config: { damping: 20, stiffness: 130 },
  });

  // Text gently fades/scales slightly right at the end during convergence
  const copyConvergenceFade = interpolate(
    convergeProgress,
    [0.25, 1],
    [1, 0.25],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  // Central convergence core glow (anticipating Scene 02 brand reveal)
  const coreGlowOpacity = interpolate(
    convergeProgress,
    [0.15, 0.95],
    [0, 0.85],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const coreGlowScale = interpolate(convergeProgress, [0.15, 1], [0.4, 1.35], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Animated grid pan
  const gridOffset = (frame * 0.45) % 64;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AmbientBackdrop
        accentColor={accentColor}
        secondaryColor={MEETSTACK_COLORS.teal}
        intensity={0.18}
        showGrid={false}
      />

      {/* Animated dark architectural grid */}
      <div
        style={{
          position: "absolute",
          inset: -64,
          backgroundImage: `linear-gradient(to right, rgba(212, 161, 138, 0.06) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(168, 197, 174, 0.05) 1px, transparent 1px)`,
          backgroundSize: "64px 64px",
          transform: `translate(${gridOffset * 0.5}px, ${gridOffset * 0.5}px)`,
          maskImage:
            "radial-gradient(ellipse 78% 72% at 50% 48%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.2) 72%, transparent 100%)",
        }}
      />

      {/* Terracotta ambient pulse orb */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: 820,
          height: 820,
          marginLeft: -410,
          marginTop: -440,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${MEETSTACK_COLORS.terracotta} 0%, transparent 66%)`,
          opacity: pulseOpacity,
          transform: `scale(${pulseScale})`,
          filter: "blur(80px)",
          pointerEvents: "none",
        }}
      />

      {/* Converging central energy ring right before Scene 02 */}
      <div
        style={{
          position: "absolute",
          top: "46%",
          left: "50%",
          width: 320,
          height: 320,
          marginLeft: -160,
          marginTop: -160,
          borderRadius: "50%",
          border: `1.5px solid ${MEETSTACK_COLORS.primary}70`,
          background: `radial-gradient(circle, ${MEETSTACK_COLORS.primary}35 0%, transparent 70%)`,
          opacity: coreGlowOpacity,
          transform: `scale(${coreGlowScale})`,
          filter: "blur(2px)",
          pointerEvents: "none",
        }}
      />

      {/* Floating fragmented disconnected tool chips */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingBottom: 80,
          pointerEvents: "none",
        }}
      >
        {FRAGMENTED_CHIPS.map((chip) => {
          const enter = spring({
            frame: Math.max(0, frame - chip.delay),
            fps,
            config: { damping: 16, stiffness: 120 },
          });

          // Drift apart gently during the first ~74% of the scene
          const driftProgress = interpolate(
            frame,
            [chip.delay, convergeStart],
            [0, 1],
            {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            },
          );

          const floatY = Math.sin((frame + chip.delay * 4) / 22) * 7;
          const driftedX = chip.baseX + chip.driftX * driftProgress;
          const driftedY = chip.baseY + chip.driftY * driftProgress + floatY;

          // Converge toward center before Scene 02
          const currentX = interpolate(convergeProgress, [0, 1], [driftedX, 0]);
          const currentY = interpolate(
            convergeProgress,
            [0, 1],
            [driftedY, -10],
          );
          const currentRot = interpolate(
            convergeProgress,
            [0, 1],
            [chip.rotation, 0],
          );
          const currentScale =
            interpolate(enter, [0, 1], [0.7, 1]) *
            interpolate(convergeProgress, [0, 0.75, 1], [1, 0.72, 0.2]);
          const chipOpacity =
            interpolate(enter, [0, 1], [0, 0.92]) *
            interpolate(convergeProgress, [0, 0.75, 1], [1, 0.85, 0]);

          return (
            <div
              key={chip.id}
              style={{
                position: "absolute",
                transform: `translate(${currentX}px, ${currentY}px) rotate(${currentRot}deg) scale(${currentScale})`,
                opacity: chipOpacity,
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 22px",
                borderRadius: 999,
                backgroundColor: "rgba(29, 36, 32, 0.86)",
                border: `1.5px solid ${MEETSTACK_COLORS.border}`,
                boxShadow: `0 18px 42px rgba(0, 0, 0, 0.45), 0 0 24px ${chip.dotColor}18`,
                fontFamily: MEETSTACK_FONTS.mono,
                fontSize: 16,
                fontWeight: 600,
                color: MEETSTACK_COLORS.foreground,
                letterSpacing: "0.02em",
              }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: chip.dotColor,
                  boxShadow: `0 0 10px ${chip.dotColor}`,
                }}
              />
              <span>{chip.label[locale]}</span>
            </div>
          );
        })}
      </AbsoluteFill>

      {/* Center Editorial Copy (above bottom subtitle safe zone) */}
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: "0 160px 100px 160px",
          boxSizing: "border-box",
          opacity: copyConvergenceFade,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            maxWidth: 1080,
          }}
        >
          {/* Top pill badge */}
          <div
            style={{
              opacity: badgeSpring,
              transform: `translateY(${interpolate(badgeSpring, [0, 1], [16, 0])}px)`,
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 18px",
              borderRadius: 999,
              backgroundColor: "rgba(29, 36, 32, 0.88)",
              border: `1px solid ${accentColor}55`,
              fontFamily: MEETSTACK_FONTS.mono,
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: "0.1em",
              color: accentColor,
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
            <span>{scene.badge}</span>
          </div>

          {/* Kinetic Word-by-Word Headline */}
          <KineticHeadline
            text={scene.headline}
            startFrame={6}
            staggerFrames={5}
            fontSize={86}
            lineHeight={1.06}
            color={MEETSTACK_COLORS.foreground}
            highlightLastWordColor={accentColor}
            maxWidth={1020}
          />

          {/* Subline */}
          {scene.subline ? (
            <p
              style={{
                margin: 0,
                maxWidth: 820,
                textAlign: "center",
                fontFamily: MEETSTACK_FONTS.sans,
                fontSize: 28,
                fontWeight: 400,
                lineHeight: 1.4,
                color: MEETSTACK_COLORS.muted,
                opacity: sublineSpring,
                transform: `translateY(${interpolate(sublineSpring, [0, 1], [20, 0])}px)`,
              }}
            >
              {scene.subline}
            </p>
          ) : null}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
