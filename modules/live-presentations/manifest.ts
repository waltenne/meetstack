import { ToolManifest } from "@meetstack/contracts";

export const livePresentationsManifest: ToolManifest = {
  id: "live-presentations",
  name: "Live Presentations",
  description:
    "Apresentações interativas com sincronização de telão, controle remoto para o palestrante, notas e reações da plateia via QR Code.",
  version: "0.1.0",
  category: "presentation",
  icon: "Presentation",
  status: "available",
  routes: [
    {
      path: "/tools/live-presentations",
      label: "Visão Geral",
      icon: "Layout",
      public: true,
      description: "Painel central da ferramenta e gerenciamento de sessões",
    },
    {
      path: "/tools/live-presentations/stage",
      label: "Telão (Stage)",
      icon: "Tv",
      role: "screen",
      public: true,
      description: "Modo projetor com operação offline resiliente",
    },
    {
      path: "/tools/live-presentations/remote",
      label: "Controle Remoto",
      icon: "Smartphone",
      role: "host",
      public: false,
      description: "Controle móvel do apresentador com teleprompter e timer",
    },
  ],
  capabilities: [
    "offline_capable",
    "realtime_sync",
    "remote_control",
    "audience_reactions",
    "speaker_notes",
    "pacing_timer",
    "laser_spotlight",
  ],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: false,
  },
  permissions: ["presentation:control", "presentation:view", "audience:react"],
  metadata: {
    offlineStrategy: "indexeddb-cache-first",
    author: "MeetStack Core Team",
    referenceArchitecture: "Clean Architecture / Hexagonal Ports",
  },
};

export default livePresentationsManifest;
