import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { SceneEnvelope } from "./explainer/components/SceneEnvelope";
import { BrandRevealScene } from "./explainer/scenes/BrandRevealScene";
import { ModuleExplainerScene } from "./explainer/scenes/ModuleExplainerScene";
import { OutroScene } from "./explainer/scenes/OutroScene";
import { ProblemScene } from "./explainer/scenes/ProblemScene";
import {
  type ExplainerInputProps,
  type ExplainerTimelineScene,
} from "./explainer/types";
import { MEETSTACK_COLORS } from "./theme";

export const MeetStackExplainer: React.FC<ExplainerInputProps> = ({
  locale,
  audioFile,
  mediaPrefix,
  tagline,
  cta,
  repoUrl,
  pillars,
  scenes,
  clipDurations,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const progress = Math.min(
    1,
    Math.max(0, frame / Math.max(1, durationInFrames - 1)),
  );

  const renderScene = (scene: ExplainerTimelineScene) => {
    switch (scene.id) {
      case "s01_problem":
        return <ProblemScene scene={scene} locale={locale} />;
      case "s02_brand":
        return (
          <BrandRevealScene
            scene={scene}
            mediaPrefix={mediaPrefix}
            clipDurations={clipDurations}
          />
        );
      case "s08_outro":
        return (
          <OutroScene
            scene={scene}
            locale={locale}
            tagline={tagline}
            cta={cta}
            repoUrl={repoUrl}
            pillars={pillars}
          />
        );
      case "s03_presentations":
      case "s04_quiz":
      case "s05_wordcloud":
      case "s06_livedraw":
      case "s07_mascotracer":
      default:
        return (
          <ModuleExplainerScene
            scene={scene}
            locale={locale}
            mediaPrefix={mediaPrefix}
            clipDurations={clipDurations}
          />
        );
    }
  };

  const hasAudio = typeof audioFile === "string" && audioFile.trim().length > 0;

  return (
    <AbsoluteFill style={{ backgroundColor: MEETSTACK_COLORS.background }}>
      {/* Master narration audio track locked 1:1 with timeline */}
      {hasAudio ? <Audio src={staticFile(audioFile)} /> : null}

      {/* Frame-locked scenes with smooth 12-frame fade envelopes */}
      {scenes.map((scene, index) => (
        <Sequence
          key={scene.id}
          from={scene.startFrame}
          durationInFrames={scene.durationFrames}
        >
          <SceneEnvelope
            durationInFrames={scene.durationFrames}
            fadeFrames={12}
            fadeIn={true}
            fadeOut={index < scenes.length - 1}
          >
            {renderScene(scene)}
          </SceneEnvelope>
        </Sequence>
      ))}

      {/* Subtle 3px gradient progress accent at very top edge (leaving bottom clear for subtitles) */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          backgroundColor: "rgba(51, 65, 57, 0.45)",
          pointerEvents: "none",
          zIndex: 50,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress * 100}%`,
            background: `linear-gradient(90deg, ${MEETSTACK_COLORS.primary} 0%, ${MEETSTACK_COLORS.teal} 62%, ${MEETSTACK_COLORS.terracotta} 100%)`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
