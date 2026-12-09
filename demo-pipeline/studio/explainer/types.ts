import { MEETSTACK_COLORS } from "../theme";

export type ExplainerSceneId =
  | "s01_problem"
  | "s02_brand"
  | "s03_presentations"
  | "s04_quiz"
  | "s05_wordcloud"
  | "s06_livedraw"
  | "s07_mascotracer"
  | "s08_outro";

export type ExplainerAccent = "sage" | "teal" | "terracotta";

export interface ExplainerTimelineScene {
  id: ExplainerSceneId;
  order: number;
  label: string;
  badge: string;
  headline: string;
  subline?: string;
  accent: ExplainerAccent;
  startFrame: number;
  durationFrames: number;
  durationSec: number;
  desktopClip?: string;
  stageClip?: string;
  mobileClip?: string;
}

export interface ExplainerInputProps extends Record<string, unknown> {
  locale: "pt-BR" | "en-US";
  fps: number;
  totalFrames: number;
  audioFile: string; // e.g. "explainer-pt-BR/master-audio.wav" inside public/
  mediaPrefix: string; // e.g. "explainer-pt-BR/" inside public/
  tagline: string;
  cta: string;
  repoUrl: string;
  pillars: [string, string, string];
  scenes: ExplainerTimelineScene[];
  clipDurations: Record<string, number>;
}

export interface ExplainerThumbnailProps extends Record<string, unknown> {
  locale: "pt-BR" | "en-US";
  title: string;
  tagline: string;
  subtitle: string;
  pillars: [string, string, string];
  previewImage?: string;
}

export function resolveAccentColor(accent: ExplainerAccent): string {
  switch (accent) {
    case "teal":
      return MEETSTACK_COLORS.teal;
    case "terracotta":
      return MEETSTACK_COLORS.terracotta;
    case "sage":
    default:
      return MEETSTACK_COLORS.primary;
  }
}

export function resolveSecondaryAccent(accent: ExplainerAccent): string {
  switch (accent) {
    case "teal":
      return MEETSTACK_COLORS.primary;
    case "terracotta":
      return MEETSTACK_COLORS.primary;
    case "sage":
    default:
      return MEETSTACK_COLORS.teal;
  }
}

export function joinMediaPath(mediaPrefix: string, clipName?: string): string {
  if (!clipName) {
    return "";
  }
  if (!mediaPrefix) {
    return clipName;
  }
  const normalizedPrefix = mediaPrefix.endsWith("/")
    ? mediaPrefix
    : `${mediaPrefix}/`;
  if (clipName.startsWith(normalizedPrefix)) {
    return clipName;
  }
  return `${normalizedPrefix}${clipName}`;
}

export function resolveClipDurationsForSmartVideo(
  mediaPrefix: string,
  clipName: string | undefined,
  clipDurations: Record<string, number>,
): { resolvedClipPath: string; resolvedDurations: Record<string, number> } {
  const resolvedClipPath = joinMediaPath(mediaPrefix, clipName);
  if (!resolvedClipPath || !clipName) {
    return { resolvedClipPath: "", resolvedDurations: clipDurations };
  }
  const duration =
    clipDurations[resolvedClipPath] ?? clipDurations[clipName] ?? undefined;
  if (duration === undefined) {
    return { resolvedClipPath, resolvedDurations: clipDurations };
  }
  return {
    resolvedClipPath,
    resolvedDurations: {
      ...clipDurations,
      [resolvedClipPath]: duration,
    },
  };
}

export const DEFAULT_EXPLAINER_SCENES: ExplainerTimelineScene[] = [
  {
    id: "s01_problem",
    order: 1,
    label: "Problem",
    badge: "THE CHALLENGE",
    headline: "Events are about people.",
    subline:
      "Not juggling disconnected slides, forms, spreadsheets, and raffle links.",
    accent: "terracotta",
    startFrame: 0,
    durationFrames: 210,
    durationSec: 7,
  },
  {
    id: "s02_brand",
    order: 2,
    label: "MeetStack",
    badge: "ONE UNIFIED PLATFORM",
    headline: "MeetStack",
    subline: "One calm, real-time control room for live events.",
    accent: "sage",
    startFrame: 210,
    durationFrames: 240,
    durationSec: 8,
    desktopClip: "dashboard.webm",
  },
  {
    id: "s03_presentations",
    order: 3,
    label: "Live Presentations",
    badge: "LIVE PRESENTATIONS",
    headline: "Offline-ready stage, live audience reactions",
    subline: "Stage screen synced with audience phones via instant QR Code",
    accent: "sage",
    startFrame: 450,
    durationFrames: 270,
    durationSec: 9,
    stageClip: "presentations-stage.webm",
    mobileClip: "presentations-mobile.webm",
  },
  {
    id: "s04_quiz",
    order: 4,
    label: "Live Quiz",
    badge: "LIVE QUIZ",
    headline: "Real-time trivia that energizes the room",
    subline: "Live countdowns, instant answers, and dynamic leaderboard",
    accent: "teal",
    startFrame: 720,
    durationFrames: 270,
    durationSec: 9,
    stageClip: "quiz-stage.webm",
    mobileClip: "quiz-mobile.webm",
  },
  {
    id: "s05_wordcloud",
    order: 5,
    label: "Word Cloud",
    badge: "WORD CLOUD",
    headline: "Turn audience voices into a living visual",
    subline: "Weighted keywords update live on stage as participants submit",
    accent: "sage",
    startFrame: 990,
    durationFrames: 270,
    durationSec: 9,
    stageClip: "wordcloud-stage.webm",
    mobileClip: "wordcloud-mobile.webm",
  },
  {
    id: "s06_livedraw",
    order: 6,
    label: "Live Draw",
    badge: "LIVE DRAW",
    headline: "Transparent, verifiable prize draws",
    subline: "Cryptographically secure selection built for live audiences",
    accent: "terracotta",
    startFrame: 1260,
    durationFrames: 270,
    durationSec: 9,
    stageClip: "livedraw-stage.webm",
    mobileClip: "livedraw-mobile.webm",
  },
  {
    id: "s07_mascotracer",
    order: 7,
    label: "Mascot Racer",
    badge: "MASCOT RACER",
    headline: "High-energy live race powered by the crowd",
    subline: "Every tap on mobile propels mascots across the stage",
    accent: "terracotta",
    startFrame: 1530,
    durationFrames: 270,
    durationSec: 9,
    stageClip: "mascotracer-stage.webm",
    mobileClip: "mascotracer-mobile.webm",
  },
  {
    id: "s08_outro",
    order: 8,
    label: "Outro",
    badge: "BUILT FOR REAL EVENTS",
    headline: "More control for organizers. More engagement for everyone.",
    subline: "More control for organizers. More engagement for everyone.",
    accent: "sage",
    startFrame: 1800,
    durationFrames: 300,
    durationSec: 10,
  },
];

export const DEFAULT_EXPLAINER_PROPS: ExplainerInputProps = {
  locale: "en-US",
  fps: 30,
  totalFrames: 2100,
  audioFile: "",
  mediaPrefix: "",
  tagline: "Connect people. Create experiences.",
  cta: "Deploy in minutes with Docker — 100% open source",
  repoUrl: "github.com/waltenne/meetstack",
  pillars: ["Open Source", "Self-hosted", "Local-first"],
  scenes: DEFAULT_EXPLAINER_SCENES,
  clipDurations: {},
};

export const DEFAULT_EXPLAINER_THUMBNAIL_PROPS: ExplainerThumbnailProps = {
  locale: "en-US",
  title: "MeetStack",
  tagline: "Connect people. Create experiences.",
  subtitle:
    "Open-source, self-hosted live event platform: Presentations, Quiz, Word Cloud, Live Draw & Mascot Racer.",
  pillars: ["Open Source", "Self-hosted", "Local-first"],
  previewImage: "dashboard.png",
};
