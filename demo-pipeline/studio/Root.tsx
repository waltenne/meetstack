import React from "react";
import { Composition, Still } from "remotion";
import { MeetStackExplainer } from "./MeetStackExplainer";
import { MeetStackExplainerThumbnail } from "./MeetStackExplainerThumbnail";
import { MeetStackPreview } from "./MeetStackPreview";
import { MeetStackShowcase } from "./MeetStackShowcase";
import {
  DEFAULT_EXPLAINER_PROPS,
  DEFAULT_EXPLAINER_THUMBNAIL_PROPS,
  type ExplainerInputProps,
  type ExplainerThumbnailProps,
} from "./explainer/types";
import { PREVIEW_DIMENSIONS, VIDEO_DIMENSIONS } from "./theme";
import {
  DEFAULT_PREVIEW_PROPS,
  DEFAULT_SHOWCASE_PROPS,
  SHOWCASE_TOTAL_DURATION_SEC,
  type PreviewInputProps,
  type ShowcaseInputProps,
} from "./types";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MeetStackShowcase"
        component={MeetStackShowcase}
        durationInFrames={
          SHOWCASE_TOTAL_DURATION_SEC * DEFAULT_SHOWCASE_PROPS.fps
        }
        fps={DEFAULT_SHOWCASE_PROPS.fps}
        width={VIDEO_DIMENSIONS.width}
        height={VIDEO_DIMENSIONS.height}
        defaultProps={DEFAULT_SHOWCASE_PROPS}
        calculateMetadata={({ props }: { props: ShowcaseInputProps }) => {
          const resolvedFps = props.fps === 60 ? 60 : 30;
          return {
            fps: resolvedFps,
            durationInFrames: Math.round(
              SHOWCASE_TOTAL_DURATION_SEC * resolvedFps,
            ),
            width: VIDEO_DIMENSIONS.width,
            height: VIDEO_DIMENSIONS.height,
          };
        }}
      />

      <Still
        id="MeetStackPreview"
        component={MeetStackPreview}
        width={PREVIEW_DIMENSIONS.width}
        height={PREVIEW_DIMENSIONS.height}
        defaultProps={DEFAULT_PREVIEW_PROPS satisfies PreviewInputProps}
      />

      <Composition
        id="MeetStackExplainer"
        component={MeetStackExplainer}
        durationInFrames={DEFAULT_EXPLAINER_PROPS.totalFrames}
        fps={DEFAULT_EXPLAINER_PROPS.fps}
        width={VIDEO_DIMENSIONS.width}
        height={VIDEO_DIMENSIONS.height}
        defaultProps={DEFAULT_EXPLAINER_PROPS}
        calculateMetadata={({ props }: { props: ExplainerInputProps }) => {
          const resolvedFps =
            typeof props.fps === "number" && props.fps > 0
              ? Math.round(props.fps)
              : DEFAULT_EXPLAINER_PROPS.fps;
          const resolvedFrames =
            typeof props.totalFrames === "number" && props.totalFrames > 0
              ? Math.round(props.totalFrames)
              : DEFAULT_EXPLAINER_PROPS.totalFrames;
          return {
            fps: resolvedFps,
            durationInFrames: resolvedFrames,
            width: VIDEO_DIMENSIONS.width,
            height: VIDEO_DIMENSIONS.height,
          };
        }}
      />

      <Still
        id="MeetStackExplainerThumbnail"
        component={MeetStackExplainerThumbnail}
        width={PREVIEW_DIMENSIONS.width}
        height={PREVIEW_DIMENSIONS.height}
        defaultProps={
          DEFAULT_EXPLAINER_THUMBNAIL_PROPS satisfies ExplainerThumbnailProps
        }
      />
    </>
  );
};
