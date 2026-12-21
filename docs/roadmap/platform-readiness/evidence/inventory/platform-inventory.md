# Platform inventory @ 215e9e05a7c938d7543a9b84fd84eb80e9ca17a9

## Module manifests (id/status/realtime/capabilities)

--- modules/crm/manifest.ts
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

--- modules/live-interactions/manifest.ts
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
"Competições interati
--- modules/live-presentations/manifest.ts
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
"audienc
--- modules/live-raffle/manifest.ts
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
path: "/tools/raffle",
label: "Telão do Sorteio",
icon: "Tv",
role: "screen",
public: true,
description:
"Telão interativo com nomes flutuantes, roleta de suspense e pódio",
},
{
path: "/tools/live-raffle",
label: "Visão Geral",
icon: "Layout",
public: true,
description: "Telão central de controle do sorteio",
},
{
path: "/session",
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

--- modules/mascot-racer/manifest.ts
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

## Feature flag / configuration references

packages/core/dist/db/schema.d.ts
packages/core/src/db/schema.ts

## Auth/authz modules

apps/api/src/admin-auth.ts
apps/api/src/auth-middleware.ts
apps/api/src/authorization-middleware.ts
apps/api/src/auth-routes.ts
apps/api/src/rbac-routes.ts
apps/api/src/session-endpoint-routes.ts
packages/core/src/iam/authorization.ts
packages/core/src/iam/errors.ts
packages/core/src/iam/index.ts
packages/core/src/iam/password.ts
packages/core/src/iam/rbac-catalog.ts
packages/core/src/iam/rbac-repository.ts
packages/core/src/iam/rbac-service.ts
packages/core/src/iam/repository.ts
packages/core/src/iam/service.ts
packages/core/src/iam/smtp-mailer.ts
packages/core/src/repositories/postgres-session-repository.ts
packages/core/src/session-service.ts
packages/core/src/session-store.ts

## Storage / cache / realtime implementations

apps/api/src/realtime.ts
apps/api/src/socket-client-ip.ts
apps/api/src/storage-routes.ts
apps/api/src/storage-routes.ts.bak
apps/api/src/storage-routes.ts.tmp
packages/realtime/src/channels.ts
packages/realtime/src/envelope.ts
packages/realtime/src/index.ts

## UI tokens / theme files

apps/web/src/components/docs/DocsSearchDialog.tsx
apps/web/src/components/docs/DocsSidebar.tsx
apps/web/src/components/settings/ThemeSelectorCards.tsx
apps/web/src/components/theme-studio/ThemeFamilyThumbnail.tsx
apps/web/src/components/theme-studio/ThemePreview.tsx
apps/web/src/components/theme-studio/ThemeStudioDialog.tsx
apps/web/src/context/ThemeContext.tsx
apps/web/src/index.css
apps/web/src/lib/accent-tokens.ts
apps/web/src/lib/theme-registry.ts

## Docs index

docs/agents/SKILLS-INVENTORY.md
docs/agents/UI-UX-SKILLS.md
docs/agents/UI-UX-WORKFLOW.md
docs/architecture/hybrid-backend-adapters.md
docs/architecture/live-presentations-api.md
docs/architecture/live-raffle-api.md
docs/architecture/module-contract.md
docs/architecture/module-settings.md
docs/architecture/overview.md
docs/architecture/persistence-cache-public-urls.md
docs/architecture/presentation-import.md
docs/architecture/realtime.md
docs/architecture/session-security.md
docs/architecture/storage-api.md
docs/archive/README.md
docs/decisions/001-monorepo-modular-architecture.md
docs/decisions/002-typed-module-manifest-registry.md
docs/decisions/003-session-realtime-protocol.md
docs/decisions/004-persistence-and-external-infrastructure-strategy.md
docs/decisions/005-license-and-reference-reuse-policy.md
docs/decisions/006-postgresql-drizzle-persistence.md
docs/decisions/007-cloudflare-tunnel-and-public-url-resolver.md
docs/decisions/008-facade-multiagent-coordination-model.md
docs/decisions/009-live-raffle-end-to-end-realtime-and-tunnel-modes.md
docs/decisions/010-three-agent-orchestration-and-availability-fallback.md
docs/decisions/011-opencode-free-model-rotation-and-fallback.md
docs/decisions/012-live-presentations-mvp-and-offline-stage.md
docs/decisions/013-local-first-hybrid-infrastructure.md
docs/decisions/014-object-storage-integration-and-backup-strategy.md
docs/decisions/015-frontend-redesign-shadcn-ui-modularization.md
docs/decisions/016-shadcn-ui-nova-neutral-dark-restructuring.md
docs/decisions/017-mascot-racer-threejs-r3f.md
docs/decisions/018-live-quiz-experience-2.0.md
docs/decisions/019-cinematic-podium-3d.md
docs/demo-pipeline.md
docs/design/brand-guidelines.md
docs/engineering/appearance-3.0-evidence.md
docs/engineering/repository-consolidation-1.0.md
docs/explainer-pipeline.md
docs/README.md
docs/releases/README.md
docs/roadmap/README.md
