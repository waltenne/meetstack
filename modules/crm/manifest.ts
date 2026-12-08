import type { ToolManifest } from "@meetstack/contracts";

export const crmManifest: ToolManifest = {
  id: "crm",
  name: "CRM",
  description:
    "Relacionamento com patrocinadores, palestrantes, parceiros e participantes por edição de evento.",
  version: "0.1.0",
  icon: "Handshake",
  category: "management",
  status: "available",
  capabilities: ["contacts", "organizations", "sponsorships", "activities"],
  runtime: {
    backend: true,
    realtime: false,
    database: false,
    cache: false,
  },
  permissions: ["crm:read", "crm:write"],
  routes: [
    {
      path: "/tools/crm",
      label: "CRM",
      role: "host",
    },
  ],
};
