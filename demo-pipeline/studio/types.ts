import { MEETSTACK_COLORS } from "./theme";

export type ShowcaseLocale = "en" | "pt-BR";

export interface ShowcaseInputProps {
  locale: ShowcaseLocale;
  fps: number;
  clipDurations: Record<string, number>;
  availableClips: string[];
  [key: string]: unknown;
}

export interface PreviewInputProps {
  locale: ShowcaseLocale;
  hasDashboardScreenshot: boolean;
  version: string;
  [key: string]: unknown;
}

export interface LocalizedText {
  en: string;
  "pt-BR": string;
}

export interface ModuleSceneConfig {
  id: string;
  badge: string;
  headline: LocalizedText;
  stageClip: string;
  mobileClip: string;
  durationSec: number;
  accentColor: string;
  urlPath: string;
  highImpact?: boolean;
}

export const SHOWCASE_TOTAL_DURATION_SEC = 70;
export const TRANSITION_DURATION_SEC = 0.5;

export const INTRO_DURATION_SEC = 4;
export const DASHBOARD_DURATION_SEC = 5;
export const OUTRO_DURATION_SEC = 5;

export const MODULE_SCENES: readonly ModuleSceneConfig[] = [
  {
    id: "live-presentations",
    badge: "Live Presentations",
    headline: {
      en: "Present. Connect. Engage.",
      "pt-BR": "Apresente. Conecte. Engaje.",
    },
    stageClip: "live-presentations-stage.mp4",
    mobileClip: "live-presentations-mobile.mp4",
    durationSec: 13,
    accentColor: MEETSTACK_COLORS.primary,
    urlPath: "meetstack.local/presentations/stage",
  },
  {
    id: "live-quiz",
    badge: "Live Quiz",
    headline: {
      en: "Make learning competitive.",
      "pt-BR": "Torne o aprendizado competitivo.",
    },
    stageClip: "live-quiz-stage.mp4",
    mobileClip: "live-quiz-mobile.mp4",
    durationSec: 13,
    accentColor: MEETSTACK_COLORS.teal,
    urlPath: "meetstack.local/quiz/stage",
  },
  {
    id: "word-cloud",
    badge: "Word Cloud",
    headline: {
      en: "Turn ideas into live insights.",
      "pt-BR": "Transforme ideias em insights ao vivo.",
    },
    stageClip: "word-cloud-stage.mp4",
    mobileClip: "word-cloud-mobile.mp4",
    durationSec: 9,
    accentColor: MEETSTACK_COLORS.primary,
    urlPath: "meetstack.local/word-cloud/stage",
  },
  {
    id: "live-draw",
    badge: "Live Draw",
    headline: {
      en: "Make every giveaway memorable.",
      "pt-BR": "Torne cada sorteio memorável.",
    },
    stageClip: "live-draw-stage.mp4",
    mobileClip: "live-draw-mobile.mp4",
    durationSec: 8,
    accentColor: MEETSTACK_COLORS.teal,
    urlPath: "meetstack.local/draw/stage",
  },
  {
    id: "mascot-racer",
    badge: "Mascot Racer",
    headline: {
      en: "Let the fun begin.",
      "pt-BR": "Que comece a diversão.",
    },
    stageClip: "mascot-racer-stage.mp4",
    mobileClip: "mascot-racer-mobile.mp4",
    durationSec: 13,
    accentColor: MEETSTACK_COLORS.terracotta,
    urlPath: "meetstack.local/racer/stage",
    highImpact: true,
  },
] as const;

export const COPY = {
  intro: {
    title: "MeetStack",
    tagline: {
      en: "Open-source. Local-first. Interactive.",
      "pt-BR": "Open-source. Local-first. Interativo.",
    },
  },
  dashboard: {
    badge: "Dashboard",
    headline: {
      en: "Your event. One platform.",
      "pt-BR": "Seu evento. Uma plataforma.",
    },
    urlPath: "meetstack.local/dashboard",
  },
  outro: {
    headline: {
      en: "Events are better together.",
      "pt-BR": "Eventos são melhores juntos.",
    },
    subtitle: "Open Source · Self-hosted · Local-first",
    repo: "github.com/waltenne/meetstack",
  },
  preview: {
    tagline: {
      en: "Open-source Event Operating System for live stages and audiences.",
      "pt-BR":
        "Sistema operacional open-source para palcos e plateias ao vivo.",
    },
    pills: [
      "Live Presentations",
      "Live Quiz",
      "Word Cloud",
      "Live Draw",
      "Mascot Racer",
    ],
  },
} as const;

export const DEFAULT_SHOWCASE_PROPS: ShowcaseInputProps = {
  locale: "en",
  fps: 30,
  clipDurations: {},
  availableClips: [
    "dashboard-desktop.mp4",
    "live-presentations-stage.mp4",
    "live-presentations-mobile.mp4",
    "live-quiz-stage.mp4",
    "live-quiz-mobile.mp4",
    "word-cloud-stage.mp4",
    "word-cloud-mobile.mp4",
    "live-draw-stage.mp4",
    "live-draw-mobile.mp4",
    "mascot-racer-stage.mp4",
    "mascot-racer-mobile.mp4",
  ],
};

export const DEFAULT_PREVIEW_PROPS: PreviewInputProps = {
  locale: "en",
  hasDashboardScreenshot: true,
  version: "v0.1.0",
};
