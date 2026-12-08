import type { ToolManifest } from "@meetstack/contracts";

export const liveInteractionsManifest: ToolManifest = {
  id: "live-interactions",
  name: "Interações ao vivo",
  description:
    "Enquetes, quizzes com pontuação e perguntas da plateia em tempo real.",
  version: "0.1.0",
  icon: "Sparkles",
  category: "engagement",
  status: "available",
  capabilities: ["realtime", "qr-join", "quiz", "polls", "qa"],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: false,
  },
  permissions: ["interactions:host", "interactions:participate"],
  routes: [
    {
      path: "/tools/live-interactions",
      label: "Interações ao vivo",
      role: "host",
    },
    {
      path: "/interactions/stage/:code",
      label: "Telão",
      role: "screen",
      public: true,
    },
    {
      path: "/interactions/remote/:code",
      label: "Controle remoto",
      role: "host",
    },
    {
      path: "/interactions/session/:code",
      label: "Plateia",
      role: "participant",
      public: true,
    },
  ],
};

export const liveQuizManifest: ToolManifest = {
  id: "live-quiz",
  name: "Quiz ao vivo",
  description:
    "Competições interativas com perguntas, pontuação em tempo real, temporizador e pódio 3D cinematográfico.",
  version: "0.1.0",
  icon: "Sparkles",
  category: "engagement",
  status: "available",
  capabilities: ["realtime", "qr-join", "quiz", "podium-3d"],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: false,
  },
  permissions: ["interactions:host", "interactions:participate"],
  routes: [
    {
      path: "/tools/live-quiz",
      label: "Quiz ao vivo",
      role: "host",
    },
    {
      path: "/quiz/stage/:code",
      label: "Telão",
      role: "screen",
      public: true,
    },
    {
      path: "/quiz/join/:code",
      label: "Participante",
      role: "participant",
      public: true,
    },
  ],
};

export const wordCloudManifest: ToolManifest = {
  id: "word-cloud",
  name: "Nuvem de palavras",
  description:
    "Colete palavras e opiniões da audiência ao vivo com 6 visualizações, normalização Unicode e moderação.",
  version: "0.1.0",
  icon: "Cloud",
  category: "engagement",
  status: "available",
  capabilities: ["realtime", "qr-join", "word-cloud"],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: false,
  },
  permissions: ["interactions:host", "interactions:participate"],
  routes: [
    {
      path: "/tools/word-cloud",
      label: "Nuvem de palavras",
      role: "host",
    },
    {
      path: "/word-cloud/stage/:code",
      label: "Telão",
      role: "screen",
      public: true,
    },
    {
      path: "/word-cloud/join/:code",
      label: "Participante",
      role: "participant",
      public: true,
    },
  ],
};
