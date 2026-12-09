import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { DashboardScene } from "./scenes/DashboardScene";
import { IntroScene } from "./scenes/IntroScene";
import { ModuleStageScene } from "./scenes/ModuleStageScene";
import { OutroScene } from "./scenes/OutroScene";
import { MEETSTACK_COLORS } from "./theme";
import {
  DASHBOARD_DURATION_SEC,
  INTRO_DURATION_SEC,
  MODULE_SCENES,
  OUTRO_DURATION_SEC,
  TRANSITION_DURATION_SEC,
  type ShowcaseInputProps,
} from "./types";

export const MeetStackShowcase: React.FC<ShowcaseInputProps> = ({
  locale,
  clipDurations,
  availableClips,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const fadeFrames = Math.round(TRANSITION_DURATION_SEC * fps);
  const introFrames = Math.round(INTRO_DURATION_SEC * fps) + fadeFrames;
  const dashboardFrames = Math.round(DASHBOARD_DURATION_SEC * fps) + fadeFrames;
  const outroFrames = Math.round(OUTRO_DURATION_SEC * fps);

  const progress = Math.min(
    1,
    Math.max(0, frame / Math.max(1, durationInFrames - 1)),
  );

  return (
    <AbsoluteFill style={{ backgroundColor: MEETSTACK_COLORS.background }}>
      <TransitionSeries>
        {/* Scene 01 — Introduction (0–4s) */}
        <TransitionSeries.Sequence durationInFrames={introFrames}>
          <IntroScene locale={locale} />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: fadeFrames })}
        />

        {/* Scene 02 — Dashboard (4–9s) */}
        <TransitionSeries.Sequence durationInFrames={dashboardFrames}>
          <DashboardScene
            locale={locale}
            clipDurations={clipDurations}
            availableClips={availableClips}
            totalSceneFrames={dashboardFrames}
          />
        </TransitionSeries.Sequence>

        {/* Scenes 03–07 — Interactive Modules (9–65s) */}
        {MODULE_SCENES.map((scene) => {
          const sceneFrames = Math.round(scene.durationSec * fps) + fadeFrames;
          return (
            <React.Fragment key={scene.id}>
              <TransitionSeries.Transition
                presentation={fade()}
                timing={linearTiming({ durationInFrames: fadeFrames })}
              />
              <TransitionSeries.Sequence durationInFrames={sceneFrames}>
                <ModuleStageScene
                  config={scene}
                  locale={locale}
                  clipDurations={clipDurations}
                  availableClips={availableClips}
                  totalSceneFrames={sceneFrames}
                />
              </TransitionSeries.Sequence>
            </React.Fragment>
          );
        })}

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({ durationInFrames: fadeFrames })}
        />

        {/* Scene 08 — Outro (65–70s) */}
        <TransitionSeries.Sequence durationInFrames={outroFrames}>
          <OutroScene locale={locale} />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      {/* Subtle global timeline progress bar */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 4,
          backgroundColor: "rgba(51, 65, 57, 0.45)",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress * 100}%`,
            background: `linear-gradient(90deg, ${MEETSTACK_COLORS.primary} 0%, ${MEETSTACK_COLORS.teal} 65%, ${MEETSTACK_COLORS.terracotta} 100%)`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
