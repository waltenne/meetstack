import React from "react";
import { OffthreadVideo, staticFile } from "remotion";
import { MEETSTACK_COLORS, MEETSTACK_FONTS } from "../theme";

interface SmartVideoProps {
  clipName: string;
  sceneDurationSec: number;
  clipDurations: Record<string, number>;
  availableClips: string[];
  objectFit?: "cover" | "contain";
}

export function computePlaybackRate(
  clipDurationSec: number | undefined,
  sceneDurationSec: number,
): number {
  if (!clipDurationSec || clipDurationSec <= 0 || sceneDurationSec <= 0) {
    return 1;
  }
  const raw = clipDurationSec / sceneDurationSec;
  return Math.min(1.6, Math.max(0.75, Number(raw.toFixed(3))));
}

export const SmartVideo: React.FC<SmartVideoProps> = ({
  clipName,
  sceneDurationSec,
  clipDurations,
  availableClips,
  objectFit = "cover",
}) => {
  const isAvailable =
    availableClips.length === 0 || availableClips.includes(clipName);

  if (!isAvailable) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          backgroundColor: MEETSTACK_COLORS.surface,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          color: MEETSTACK_COLORS.muted,
          fontFamily: MEETSTACK_FONTS.mono,
          fontSize: 14,
          padding: 24,
          textAlign: "center",
        }}
      >
        <div
          style={{
            padding: "6px 12px",
            borderRadius: 999,
            border: `1px solid ${MEETSTACK_COLORS.border}`,
            color: MEETSTACK_COLORS.primary,
          }}
        >
          Clip pending capture
        </div>
        <span>{clipName}</span>
      </div>
    );
  }

  const playbackRate = computePlaybackRate(
    clipDurations[clipName],
    sceneDurationSec,
  );

  return (
    <OffthreadVideo
      src={staticFile(clipName)}
      muted
      playbackRate={playbackRate}
      style={{
        width: "100%",
        height: "100%",
        objectFit,
        display: "block",
      }}
    />
  );
};
