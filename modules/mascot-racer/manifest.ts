import type { ToolManifest } from "@meetstack/contracts";

export const mascotRacerManifest: ToolManifest = {
  id: "mascot-racer",
  name: "Mascot Racer",
  description:
    "Sorteios gamificados em corridas animadas com temas, mascotes personalizados e seleção criptograficamente segura.",
  version: "0.1.0",
  category: "engagement",
  icon: "Trophy",
  status: "beta",
  routes: [
    {
      path: "/tools/mascot-racer",
      label: "Mascot Racer",
      icon: "Trophy",
      public: false,
      description: "Dashboard e gerenciamento de corridas",
    },
    {
      path: "/racer/stage",
      label: "Telão da Corrida",
      icon: "Tv",
      role: "screen",
      public: true,
      description: "Telão animado em tempo real para projeção",
    },
    {
      path: "/racer/join",
      label: "Entrar na Corrida",
      icon: "UserPlus",
      role: "participant",
      public: true,
      description: "Entrada mobile-first via QR Code ou código",
    },
  ],
  capabilities: [
    "cryptographic_randomness",
    "deferred_reveal",
    "qr_join",
    "custom_mascots",
    "peloton_scaling",
  ],
  runtime: {
    backend: true,
    realtime: true,
    database: false,
    cache: false,
  },
  permissions: ["racer:admin", "racer:join", "racer:draw"],
};
