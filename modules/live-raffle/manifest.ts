import { ToolManifest } from "@meetstack/contracts";

export const liveRaffleManifest: ToolManifest = {
  id: "live-raffle",
  name: "Live Raffle",
  description:
    "Sorteios interativos com telão dinâmico, código de 6 caracteres, inscrição simplificada via smartphone e aleatoriedade criptograficamente segura.",
  version: "0.1.0",
  category: "engagement",
  icon: "Gift",
  status: "available",
  routes: [
    {
      path: "/tools/live-raffle",
      label: "Visão Geral",
      icon: "Layout",
      public: true,
      description:
        "Painel central de controle do sorteio e configuração de rodadas",
    },
    {
      path: "/tools/live-raffle/stage",
      label: "Telão do Sorteio",
      icon: "Tv",
      role: "screen",
      public: true,
      description:
        "Telão interativo com nomes flutuantes, roleta de suspense e pódio",
    },
    {
      path: "/tools/live-raffle/join",
      label: "Entrar no Sorteio",
      icon: "UserPlus",
      role: "participant",
      public: true,
      description: "Inscrição móvel instantânea para participantes da plateia",
    },
  ],
  capabilities: [
    "cryptographic_randomness",
    "deferred_reveal",
    "atomic_draw",
    "realtime_names",
    "winner_history",
    "duplicate_prevention",
    "multi_winner_support",
  ],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: true,
  },
  permissions: ["raffle:admin", "raffle:join", "raffle:draw"],
  metadata: {
    randomEngine: "node:crypto.randomInt (Fisher-Yates)",
    deferredRevealIntervalMs: 5000,
    author: "MeetStack Core Team",
    referenceArchitecture: "Clean Architecture / Hexagonal Ports",
  },
};

export default liveRaffleManifest;
