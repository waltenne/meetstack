export type ExplainerLocale = "pt-BR" | "en-US";

export type ExplainerSceneId =
  | "s01_problem"
  | "s02_brand"
  | "s03_presentations"
  | "s04_quiz"
  | "s05_wordcloud"
  | "s06_livedraw"
  | "s07_mascotracer"
  | "s08_outro";

export interface ExplainerSceneScript {
  id: ExplainerSceneId;
  order: number;
  label: string;
  /** Exact official narration text (used for subtitles & display) */
  narration: string;
  /** Subtitle cues split cleanly for readable 1-2 line captions */
  subtitleChunks: string[];
  /** On-screen kinetic headline */
  headline: string;
  /** Short supporting kicker/badge */
  badge: string;
  /** Optional secondary kinetic line */
  subline?: string;
  /** Lead-in silence before voice starts (seconds) */
  leadInSec: number;
  /** Breathing room after voice ends (seconds) */
  tailOutSec: number;
  /** Minimum scene duration (seconds) so motion graphics breathe */
  minDurationSec: number;
  /** Visual clip mapping (from tmp/recordings/<locale>/) */
  stageClip?: string;
  mobileClip?: string;
  desktopClip?: string;
  /** Accent token key */
  accent: "sage" | "teal" | "terracotta";
  /** Sound effects cues (offset in seconds relative to scene start) */
  sfxCues: Array<{
    effect:
      | "brand_reveal"
      | "transition"
      | "ui_pop"
      | "response_tick"
      | "countdown"
      | "podium_fanfare"
      | "raffle_roll"
      | "race_start"
      | "celebration";
    offsetSec: number;
    gainDb?: number;
  }>;
}

export interface ExplainerLocaleConfig {
  locale: ExplainerLocale;
  demoCaptureLocale: "pt-BR" | "en";
  title: string;
  tagline: string;
  cta: string;
  repoUrl: string;
  defaultVoice: string;
  candidateVoices: string[];
  voiceRate: string;
  voicePitch: string;
  /** Pronunciation replacements applied ONLY before TTS synthesis (subtitles keep official spelling) */
  pronunciationMap: Array<[RegExp, string]>;
  pillars: [string, string, string];
  thumbnailSubtitle: string;
  scenes: ExplainerSceneScript[];
}

export const EXPLAINER_SCRIPTS: Record<ExplainerLocale, ExplainerLocaleConfig> =
  {
    "pt-BR": {
      locale: "pt-BR",
      demoCaptureLocale: "pt-BR",
      title: "MeetStack — Conecte pessoas. Crie experiências.",
      tagline: "Conecte pessoas. Crie experiências.",
      cta: "Conheça o projeto no GitHub.",
      repoUrl: "github.com/waltenne/meetstack",
      defaultVoice: "pt-BR-ThalitaMultilingualNeural",
      candidateVoices: [
        "pt-BR-ThalitaMultilingualNeural",
        "pt-BR-AntonioNeural",
        "pt-BR-FranciscaNeural",
      ],
      voiceRate: "-2%",
      voicePitch: "+0Hz",
      pronunciationMap: [
        [/\bMeetStack\b/g, "Meet Stack"],
        [/\bQR Code\b/g, "Q R Code"],
        [/\bGitHub\b/g, "Git Hub"],
        [/\blocal-first\b/gi, "local first"],
        [/\bself-hosted\b/gi, "self hosted"],
        [/\bopen source\b/gi, "open source"],
      ],
      pillars: ["Open Source", "Self-hosted", "Local-first"],
      thumbnailSubtitle:
        "Apresentação oficial · Plataforma open source para eventos ao vivo",
      scenes: [
        {
          id: "s01_problem",
          order: 1,
          label: "Problema e contexto",
          badge: "O Desafio",
          headline: "Eventos são sobre pessoas.",
          subline:
            "Por que engajar o público ainda precisa ser tão complicado?",
          narration:
            "Eventos são sobre pessoas, conexões e experiências. Mas por que interagir com o público ainda precisa ser tão complicado?",
          subtitleChunks: [
            "Eventos são sobre pessoas, conexões e experiências.",
            "Mas por que interagir com o público ainda precisa ser tão complicado?",
          ],
          leadInSec: 0.45,
          tailOutSec: 0.55,
          minDurationSec: 7.0,
          accent: "terracotta",
          sfxCues: [{ effect: "transition", offsetSec: 0.15, gainDb: -8 }],
        },
        {
          id: "s02_brand",
          order: 2,
          label: "Revelação da marca MeetStack",
          badge: "Conheça o MeetStack",
          headline: "MeetStack",
          subline: "Eventos, meetups, workshops e apresentações interativas.",
          narration:
            "Conheça o MeetStack. Uma plataforma open source criada para transformar eventos, meetups, workshops e apresentações em experiências interativas.",
          subtitleChunks: [
            "Conheça o MeetStack.",
            "Uma plataforma open source criada para transformar eventos, meetups, workshops e apresentações em experiências interativas.",
          ],
          leadInSec: 0.4,
          tailOutSec: 0.6,
          minDurationSec: 8.0,
          desktopClip: "dashboard-desktop.mp4",
          accent: "sage",
          sfxCues: [
            { effect: "brand_reveal", offsetSec: 0.25, gainDb: -4 },
            { effect: "ui_pop", offsetSec: 3.4, gainDb: -9 },
          ],
        },
        {
          id: "s03_presentations",
          order: 3,
          label: "Live Presentations",
          badge: "Live Presentations",
          headline: "Apresente. Conecte. Interaja.",
          subline: "QR Code, perguntas e reações em tempo real",
          narration:
            "Apresente seus conteúdos, compartilhe o acesso por QR Code e receba perguntas e reações em tempo real.",
          subtitleChunks: [
            "Apresente seus conteúdos, compartilhe o acesso por QR Code",
            "e receba perguntas e reações em tempo real.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.65,
          minDurationSec: 8.5,
          stageClip: "live-presentations-stage.mp4",
          mobileClip: "live-presentations-mobile.mp4",
          accent: "teal",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "ui_pop", offsetSec: 2.2, gainDb: -9 },
            { effect: "response_tick", offsetSec: 4.5, gainDb: -10 },
          ],
        },
        {
          id: "s04_quiz",
          order: 4,
          label: "Live Quiz",
          badge: "Live Quiz",
          headline: "Conhecimento em diversão.",
          subline: "Quizzes interativos, rankings e pódio 3D",
          narration:
            "Transforme conhecimento em diversão com quizzes interativos, rankings e celebrações.",
          subtitleChunks: [
            "Transforme conhecimento em diversão",
            "com quizzes interativos, rankings e celebrações.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.85,
          minDurationSec: 8.5,
          stageClip: "live-quiz-stage.mp4",
          mobileClip: "live-quiz-mobile.mp4",
          accent: "sage",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "countdown", offsetSec: 1.8, gainDb: -9 },
            { effect: "podium_fanfare", offsetSec: 5.2, gainDb: -6 },
          ],
        },
        {
          id: "s05_wordcloud",
          order: 5,
          label: "Word Cloud",
          badge: "Word Cloud",
          headline: "Dê voz ao seu público.",
          subline: "Nuvens de palavras vivas a cada contribuição",
          narration:
            "Dê voz ao seu público com nuvens de palavras que ganham vida a cada participação.",
          subtitleChunks: [
            "Dê voz ao seu público com nuvens de palavras",
            "que ganham vida a cada participação.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.65,
          minDurationSec: 7.5,
          stageClip: "word-cloud-stage.mp4",
          mobileClip: "word-cloud-mobile.mp4",
          accent: "teal",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "response_tick", offsetSec: 2.0, gainDb: -10 },
            { effect: "response_tick", offsetSec: 3.4, gainDb: -10 },
          ],
        },
        {
          id: "s06_livedraw",
          order: 6,
          label: "Live Draw",
          badge: "Live Draw",
          headline: "Momentos memoráveis.",
          subline: "Sorteios ao vivo auditáveis e transparentes",
          narration: "Crie momentos memoráveis com sorteios ao vivo.",
          subtitleChunks: ["Crie momentos memoráveis com sorteios ao vivo."],
          leadInSec: 0.35,
          tailOutSec: 0.9,
          minDurationSec: 7.0,
          stageClip: "live-draw-stage.mp4",
          mobileClip: "live-draw-mobile.mp4",
          accent: "terracotta",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "raffle_roll", offsetSec: 1.2, gainDb: -8 },
            { effect: "celebration", offsetSec: 4.5, gainDb: -6 },
          ],
        },
        {
          id: "s07_mascotracer",
          order: 7,
          label: "Mascot Racer",
          badge: "Mascot Racer",
          headline: "Diversão para todos.",
          subline: "Corridas de mascotes em tempo real no telão",
          narration:
            "E leve a diversão ainda mais longe com corridas de mascotes, onde todos podem participar.",
          subtitleChunks: [
            "E leve a diversão ainda mais longe com corridas de mascotes,",
            "onde todos podem participar.",
          ],
          leadInSec: 0.35,
          tailOutSec: 1.1,
          minDurationSec: 9.5,
          stageClip: "mascot-racer-stage.mp4",
          mobileClip: "mascot-racer-mobile.mp4",
          accent: "terracotta",
          sfxCues: [
            { effect: "race_start", offsetSec: 0.6, gainDb: -6 },
            { effect: "celebration", offsetSec: 7.2, gainDb: -5 },
          ],
        },
        {
          id: "s08_outro",
          order: 8,
          label: "Diferenciais e encerramento",
          badge: "v0.1.0 · Open Source",
          headline: "Conecte pessoas. Crie experiências.",
          subline:
            "Mais autonomia para quem organiza. Mais participação para quem está presente.",
          narration:
            "Tudo em uma única plataforma. Open source, self-hosted e local-first. Mais autonomia para quem organiza. Mais participação para quem está presente. MeetStack. Conecte pessoas. Crie experiências. Conheça o projeto no GitHub.",
          subtitleChunks: [
            "Tudo em uma única plataforma. Open source, self-hosted e local-first.",
            "Mais autonomia para quem organiza. Mais participação para quem está presente.",
            "MeetStack. Conecte pessoas. Crie experiências.",
            "Conheça o projeto no GitHub.",
          ],
          leadInSec: 0.35,
          tailOutSec: 1.2,
          minDurationSec: 11.0,
          accent: "sage",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "brand_reveal", offsetSec: 6.5, gainDb: -6 },
          ],
        },
      ],
    },
    "en-US": {
      locale: "en-US",
      demoCaptureLocale: "en",
      title: "MeetStack — Connect people. Create experiences.",
      tagline: "Connect people. Create experiences.",
      cta: "Explore the project on GitHub.",
      repoUrl: "github.com/waltenne/meetstack",
      defaultVoice: "en-US-AndrewNeural",
      candidateVoices: [
        "en-US-AndrewNeural",
        "en-US-AvaNeural",
        "en-US-BrianNeural",
      ],
      voiceRate: "-2%",
      voicePitch: "+0Hz",
      pronunciationMap: [
        [/\bMeetStack\b/g, "Meet Stack"],
        [/\bQR code\b/gi, "Q R code"],
        [/\bGitHub\b/g, "Git Hub"],
        [/\blocal-first\b/gi, "local first"],
        [/\bself-hosted\b/gi, "self hosted"],
      ],
      pillars: ["Open Source", "Self-hosted", "Local-first"],
      thumbnailSubtitle:
        "Official Explainer · Open-source platform for interactive live events",
      scenes: [
        {
          id: "s01_problem",
          order: 1,
          label: "Problem & Context",
          badge: "The Challenge",
          headline: "Events are about people.",
          subline:
            "Why does engaging your audience still have to be so complicated?",
          narration:
            "Events are about people, connections, and experiences. So why does engaging your audience still have to be so complicated?",
          subtitleChunks: [
            "Events are about people, connections, and experiences.",
            "So why does engaging your audience still have to be so complicated?",
          ],
          leadInSec: 0.45,
          tailOutSec: 0.55,
          minDurationSec: 7.0,
          accent: "terracotta",
          sfxCues: [{ effect: "transition", offsetSec: 0.15, gainDb: -8 }],
        },
        {
          id: "s02_brand",
          order: 2,
          label: "MeetStack Brand Reveal",
          badge: "Meet MeetStack",
          headline: "MeetStack",
          subline:
            "Turn events, meetups, workshops, and talks into interactive experiences.",
          narration:
            "Meet MeetStack. An open-source platform designed to turn events, meetups, workshops, and presentations into interactive experiences.",
          subtitleChunks: [
            "Meet MeetStack.",
            "An open-source platform designed to turn events, meetups, workshops, and presentations into interactive experiences.",
          ],
          leadInSec: 0.4,
          tailOutSec: 0.6,
          minDurationSec: 8.0,
          desktopClip: "dashboard-desktop.mp4",
          accent: "sage",
          sfxCues: [
            { effect: "brand_reveal", offsetSec: 0.25, gainDb: -4 },
            { effect: "ui_pop", offsetSec: 3.4, gainDb: -9 },
          ],
        },
        {
          id: "s03_presentations",
          order: 3,
          label: "Live Presentations",
          badge: "Live Presentations",
          headline: "Present. Connect. Engage.",
          subline: "QR code join, live Q&A, and real-time reactions",
          narration:
            "Share your presentations, let your audience join with a QR code, and receive questions and reactions in real time.",
          subtitleChunks: [
            "Share your presentations, let your audience join with a QR code,",
            "and receive questions and reactions in real time.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.65,
          minDurationSec: 8.5,
          stageClip: "live-presentations-stage.mp4",
          mobileClip: "live-presentations-mobile.mp4",
          accent: "teal",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "ui_pop", offsetSec: 2.2, gainDb: -9 },
            { effect: "response_tick", offsetSec: 4.5, gainDb: -10 },
          ],
        },
        {
          id: "s04_quiz",
          order: 4,
          label: "Live Quiz",
          badge: "Live Quiz",
          headline: "Make learning fun.",
          subline:
            "Interactive quizzes, live leaderboards, and 3D celebrations",
          narration:
            "Make learning fun with interactive quizzes, leaderboards, and celebrations.",
          subtitleChunks: [
            "Make learning fun with interactive quizzes,",
            "leaderboards, and celebrations.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.85,
          minDurationSec: 8.5,
          stageClip: "live-quiz-stage.mp4",
          mobileClip: "live-quiz-mobile.mp4",
          accent: "sage",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "countdown", offsetSec: 1.8, gainDb: -9 },
            { effect: "podium_fanfare", offsetSec: 5.2, gainDb: -6 },
          ],
        },
        {
          id: "s05_wordcloud",
          order: 5,
          label: "Word Cloud",
          badge: "Word Cloud",
          headline: "Give your audience a voice.",
          subline: "Live word clouds that grow with every contribution",
          narration:
            "Give your audience a voice with live word clouds that grow with every contribution.",
          subtitleChunks: [
            "Give your audience a voice with live word clouds",
            "that grow with every contribution.",
          ],
          leadInSec: 0.35,
          tailOutSec: 0.65,
          minDurationSec: 7.5,
          stageClip: "word-cloud-stage.mp4",
          mobileClip: "word-cloud-mobile.mp4",
          accent: "teal",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "response_tick", offsetSec: 2.0, gainDb: -10 },
            { effect: "response_tick", offsetSec: 3.4, gainDb: -10 },
          ],
        },
        {
          id: "s06_livedraw",
          order: 6,
          label: "Live Draw",
          badge: "Live Draw",
          headline: "Create memorable moments.",
          subline: "Auditable CSPRNG live giveaways on stage",
          narration: "Create memorable moments with live giveaways.",
          subtitleChunks: ["Create memorable moments with live giveaways."],
          leadInSec: 0.35,
          tailOutSec: 0.9,
          minDurationSec: 7.0,
          stageClip: "live-draw-stage.mp4",
          mobileClip: "live-draw-mobile.mp4",
          accent: "terracotta",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "raffle_roll", offsetSec: 1.2, gainDb: -8 },
            { effect: "celebration", offsetSec: 4.5, gainDb: -6 },
          ],
        },
        {
          id: "s07_mascotracer",
          order: 7,
          label: "Mascot Racer",
          badge: "Mascot Racer",
          headline: "Take the fun even further.",
          subline: "Live mascot races where everyone can join in",
          narration:
            "And take the fun even further with mascot races, where everyone can join in.",
          subtitleChunks: [
            "And take the fun even further with mascot races,",
            "where everyone can join in.",
          ],
          leadInSec: 0.35,
          tailOutSec: 1.1,
          minDurationSec: 9.5,
          stageClip: "mascot-racer-stage.mp4",
          mobileClip: "mascot-racer-mobile.mp4",
          accent: "terracotta",
          sfxCues: [
            { effect: "race_start", offsetSec: 0.6, gainDb: -6 },
            { effect: "celebration", offsetSec: 7.2, gainDb: -5 },
          ],
        },
        {
          id: "s08_outro",
          order: 8,
          label: "Differentials & Outro",
          badge: "v0.1.0 · Open Source",
          headline: "Connect people. Create experiences.",
          subline: "More control for organizers. More engagement for everyone.",
          narration:
            "All in one platform. Open-source, self-hosted, and local-first. More control for organizers. More engagement for everyone. MeetStack. Connect people. Create experiences. Explore the project on GitHub.",
          subtitleChunks: [
            "All in one platform. Open-source, self-hosted, and local-first.",
            "More control for organizers. More engagement for everyone.",
            "MeetStack. Connect people. Create experiences.",
            "Explore the project on GitHub.",
          ],
          leadInSec: 0.35,
          tailOutSec: 1.2,
          minDurationSec: 11.0,
          accent: "sage",
          sfxCues: [
            { effect: "transition", offsetSec: 0.05, gainDb: -9 },
            { effect: "brand_reveal", offsetSec: 6.5, gainDb: -6 },
          ],
        },
      ],
    },
  };
