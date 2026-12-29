# 02 — Frontend Architecture Audit

## 1. Inventário de Código Frontend

| Camada                    | Escopo                                                     |  LOC Total | Maior Arquivo                     |
| :------------------------ | :--------------------------------------------------------- | ---------: | :-------------------------------- |
| `apps/web/src`            | Shell, Layouts, Contexts, Settings, Docs, Theme Studio     |     27.089 | `UsersAdminPanel.tsx` (1.639 LOC) |
| `packages/ui/src`         | Primitivos UI, Engagement Shells, QR, Markdown/Mermaid     |      3.603 | `StudioShell.tsx` (517 LOC)       |
| `modules/*/src` (TSX/CSS) | Presentations, Quiz, Word Cloud, Raffle, Mascot Racer, CRM |     42.375 | `CrmShell.tsx` (2.440 LOC)        |
| **Total inspecionado**    | **Frontend completo**                                      | **73.067** | —                                 |

## 2. Top God Components (>1.000 LOC)

| Arquivo                                                                   |   LOC | Domínio            |
| :------------------------------------------------------------------------ | ----: | :----------------- |
| `modules/crm/src/presentation/CrmShell.tsx`                               | 2.440 | CRM (Beta)         |
| `modules/live-presentations/src/presentation/RemoteControlView.tsx`       | 2.250 | Live Presentations |
| `modules/live-raffle/src/presentation/SorteioScreens.tsx`                 | 2.080 | Live Draw          |
| `modules/live-interactions/src/presentation/QuizBuilder.tsx`              | 2.074 | Live Quiz          |
| `modules/live-presentations/src/presentation/StageView.tsx`               | 1.997 | Live Presentations |
| `modules/mascot-racer/src/presentation/MascotRacerShell.tsx`              | 1.993 | Mascot Racer       |
| `modules/live-presentations/src/presentation/AudienceView.tsx`            | 1.926 | Live Presentations |
| `apps/web/src/components/settings/UsersAdminPanel.tsx`                    | 1.639 | Admin / IAM        |
| `modules/live-interactions/src/presentation/QuizControlRoom.tsx`          | 1.605 | Live Quiz          |
| `modules/live-interactions/src/presentation/QuizSettingsPanel.tsx`        | 1.493 | Live Quiz          |
| `apps/web/src/components/settings/SettingsAdminPanels.tsx`                | 1.462 | Admin / Settings   |
| `modules/live-interactions/src/presentation/QuizDashboard.tsx`            | 1.402 | Live Quiz          |
| `modules/mascot-racer/src/renderer/three/MascotRacerThreeCanvas.tsx`      | 1.391 | Mascot Racer 3D    |
| `modules/live-interactions/src/presentation/QuizStageView.tsx`            | 1.248 | Live Quiz          |
| `modules/live-presentations/src/presentation/PresentationCreateModal.tsx` | 1.178 | Live Presentations |
| `modules/live-presentations/src/presentation/DeckPreparationView.tsx`     | 1.167 | Live Presentations |
| `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx`    | 1.137 | Mascot Racer       |
| `modules/live-interactions/src/presentation/WordCloudBuilder.tsx`         | 1.126 | Word Cloud         |
| `modules/live-interactions/src/presentation/InteractionsShell.tsx`        | 1.082 | Live Interactions  |
| `apps/web/src/components/theme-studio/ThemeStudioDialog.tsx`              | 1.062 | Theme Studio       |
| `apps/web/src/components/modules/ModuleConfigSheet.tsx`                   | 1.035 | Module Manager     |
| `apps/web/src/components/Sidebar.tsx`                                     | 1.032 | App Shell          |
| `modules/live-interactions/src/presentation/QuizParticipantView.tsx`      | 1.022 | Live Quiz          |

## 3. Achados Arquiteturais Críticos

1. **Quebra de isolamento CSS entre módulos (`apps/web/src/index.css:1-2`):**
   - `live-presentation.css` (1.735 LOC) e `quiz-motion.css` são importados no entrypoint CSS global, inflando o CSS inicial para `217.9 kB` em todas as rotas.
2. **Ausência de Error Boundaries em rotas e shell (`apps/web/src/App.tsx:105-126`):**
   - Nenhum `ErrorBoundary` protege `AppContent`, `<Suspense>` ou os módulos lazy-loaded. Único boundary encontrado no repositório: `PodiumErrorBoundary` em `CinematicPodium.tsx:22`.
3. **Lazy loading parcial com barrel imports pesados:**
   - `App.tsx:33-85` faz `lazy()` corretamente por módulo, porém importa o barrel inteiro do módulo (`@meetstack/module-live-interactions` puxa Quiz + Word Cloud juntos; `@meetstack/module-live-presentations` puxa Studio + Stage + Remote + Audience).
   - `vite.config.ts` não define `build.rollupOptions.output.manualChunks`, deixando `index-DwSaI95W.js` com `1.036,67 kB`.
4. **i18n eagerly bundled (`apps/web/src/i18n/index.ts:8-43`):**
   - Todos os 30 arquivos JSON de tradução (10 namespaces × 3 idiomas: `pt-BR`, `en`, `es`) são importados estaticamente no bundle inicial.
5. **Three.js e gestão de recursos GPU:**
   - Usado em `MascotRacerThreeCanvas.tsx` (1.391 LOC) e `modules/live-interactions/src/presentation/podium/` (`podium-scene.ts`, `camera-director.ts`).
   - Lazy-loaded via `MascotRacerRenderer.tsx`, porém `MascotRacerThreeCanvas.tsx:206-232,386` cria/clona texturas sem `dispose()` explícito na troca/desmontagem (risco de retenção GPU em eventos longos).
6. **Avisos de build (Rollup / Zod v4):**
   - `zod/v4/core/regexes.js` e `util.js` emitem warnings de `@__PURE__` no Rollup durante `vite build`.
