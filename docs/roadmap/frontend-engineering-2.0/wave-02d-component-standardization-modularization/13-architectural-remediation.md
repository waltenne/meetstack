# 13 — Architectural Remediation Report (Wave 2D)

- **Branch:** `refactor/frontend-component-modularization`
- **Worktree:** `~/Documents/projects/github-waltenne/meetstack-wave-2d-component-modularization`
- **Candidate Code SHA:** `e4aa712` (remediation `c4d5cda` + Prettier formatting `e4aa712`)
- **Benchmark Baseline SHA:** `e56dda2`

## 1. Monoliths Audit (`>= 1,000 LOC`)

Baseline `e56dda2` had **27** monoliths (`22 .tsx` + `5 .ts`). Intermediate SHA `e3e431e` reduced this to **11** (`6 .tsx` + `5 .ts`). Final candidate SHA `e4aa712` reduced this further to **10** (`5 .tsx` + `5 .ts`, **−77.3% `.tsx` monoliths**).

### Extracted in Final Remediation

- `apps/web/src/components/settings/UsersAdminPanel.tsx` (`1,029` → `< 1,000` LOC): extracted `apps/web/src/components/settings/users/UserActionsMenu.tsx` cleanly with parent callback injection.

### Retained Monoliths (Individual Justifications)

| File                                                                      |  LOC  |  Type  | Verdict  | Architectural Justification                                                                                                                                                                                                                                                                    |
| :------------------------------------------------------------------------ | :---: | :----: | :------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/live-presentations/src/presentation/StageView.tsx`               | 2,019 | `.tsx` | Retained | Real-time confirmed-playback runtime (Slidev iframe postMessage bridge, host-token lease, 1600×900 scaling, screen-share capture loop, BroadcastChannel + Socket.IO dual sync). Zero component tests exist; splitting without characterization tests risks real-time desync. 0 raw `<button>`. |
| `modules/mascot-racer/src/presentation/MascotRacerShell.tsx`              | 1,997 | `.tsx` | Retained | Cohesive organizer/stage race orchestration shell (Three.js canvas already extracted into 5 modules under `renderer/three/`). 0 raw `<button>`, 0 legacy modals.                                                                                                                               |
| `modules/live-presentations/src/presentation/AudienceView.tsx`            | 1,983 | `.tsx` | Retained | Dual-transport (Socket.IO + BroadcastChannel) audience mirror, poll voting, reactions, Q&A pagination. 14/18 `<button>` migrated to `@meetstack/ui` `Button`; 4 kept as justified reaction/vote controls.                                                                                      |
| `modules/live-presentations/src/presentation/RemoteControlView.tsx`       | 1,705 | `.tsx` | Retained | Presenter remote with server-confirmed navigation, triple-write sync, WakeLock, touchpad laser pointer. Dialogs already extracted into `remote-control/Remote{Auth,Help,Links,Qa}Dialog.tsx` (−730 net LOC). 0 raw `<button>`.                                                                 |
| `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx`    | 1,138 | `.tsx` | Retained | Mobile participant race controller with real-time socket state and touch controls. 0 raw `<button>`, 0 legacy modals.                                                                                                                                                                          |
| `modules/live-interactions/src/application/quiz-session-service.ts`       | 2,625 | `.ts`  | Retained | Backend application service (outside Wave 2D frontend component scope).                                                                                                                                                                                                                        |
| `modules/mascot-racer/src/application/mascot-racer-service.ts`            | 1,689 | `.ts`  | Retained | Backend application service (outside Wave 2D frontend component scope).                                                                                                                                                                                                                        |
| `modules/live-interactions/src/application/word-cloud-service.ts`         | 1,556 | `.ts`  | Retained | Backend application service (outside Wave 2D frontend component scope).                                                                                                                                                                                                                        |
| `modules/live-presentations/src/application/live-presentation-service.ts` | 1,350 | `.ts`  | Retained | Backend application service (outside Wave 2D frontend component scope).                                                                                                                                                                                                                        |
| `modules/live-presentations/src/presentation/client.ts`                   | 1,321 | `.ts`  | Retained | Typed HTTP/Socket transport client for live presentations (cohesive API facade).                                                                                                                                                                                                               |

## 2. Legacy Primitives Audit & Classification

### `<button>` (512 baseline → 134 intermediate → **93** final, **−81.8%**)

- **Migrated in this remediation:** 41 occurrences across 14 files in `apps/web/src` and 14 of 18 occurrences in `modules/live-presentations/src/presentation/AudienceView.tsx`.
- **Remaining 93 occurrences:**
  - `modules/live-presentations/src/presentation/AudienceView.tsx` (4 JSX sites): **Justified technical exceptions** (emoji reaction tap tiles `h-12 active:scale-90` and poll Sim/Não toggle controls).
  - `apps/web/src` (89 sites): custom menu items, theme swatches, sidebar nav triggers, and interactive list/card controls (`SettingsPersonalPanels.tsx`, `UserAccountMenu.tsx`, `UserActionsMenu.tsx`, `ThemeStudioDialog.tsx`, etc.). Ordinary action buttons among these are queued for follow-up migration.

### `fixed-inset-modal` (28 baseline → **7** final, **−75.0%**)

- **Scanner false positives / non-dialog modes (3):** `modules/live-raffle/src/presentation/sorteio/OrganizerScreen.tsx:189` (fullscreen stage mode), `modules/live-presentations/src/presentation/AudienceView.tsx:853` (pointer-events-none effects layer), `modules/live-presentations/src/presentation/StageView.tsx:1139` (blackout overlay).
- **Direct Radix overlay (1):** `apps/web/src/components/docs/DocsSearchDialog.tsx:89`.
- **Legacy drawers/overlays requiring a11y follow-up (3):** `apps/web/src/layouts/AdministrationLayout.tsx:65`, `apps/web/src/layouts/DocumentationLayout.tsx:78`, `modules/live-presentations/src/presentation/StageView.tsx:1840` (slide overview).

### `<table>` (4 baseline → **4** final — 100% Justified Exceptions)

- `apps/web/src/components/docs/DocMarkdownRenderer.tsx:330`: Markdown rendered prose table.
- `apps/web/src/components/theme-studio/ThemePreview.tsx:365,512,655`: 3 miniature `text-[8px]` live theme preview mockups.

## 3. Architectural Boundaries & Governance

- `node scripts/ci/check-component-governance.mjs`: **PASS** (0 `@meetstack/ui` boundary violations, 0 cross-module imports).
- Pre-existing technical debt noted by Independent Audit #1 (not introduced by Wave 2D): 3 runtime import cycles in `UserQuickSettingsContext.tsx` ↔ quick-settings dialogs, and `raffle-service.ts` / application services reading disk directly.
