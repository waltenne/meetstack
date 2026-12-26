# 11 — Technical Debt Register

| ID | Título | Severidade | Domínio | Evidência Principal | Esforço | Wave Alvo |
| :--- | :--- | :---: | :--- | :--- | :---: | :---: |
| **TD-01** | Fallback global de deck + toggle `N` de notas sem check de host em `StageView` | **High** | Segurança / Live Presentations | `PresentationShell.tsx:128-137`, `StageView.tsx:93-114,983-1017` | M | Wave 1 / 6 |
| **TD-02** | `hostToken` em query string e persistido antes de verificação | **High** | Segurança / Live Presentations | `DeckPreparationView.tsx:345-346`, `RemoteControlView.tsx:71-95` | M | Wave 1 / 6 |
| **TD-03** | Bundle inicial > 1 MB raw (1.036,67 kB) sem `manualChunks` e com 30 JSONs i18n estáticos | **High** | Performance | `vite.config.ts`, `apps/web/src/i18n/index.ts` | M | Wave 4 |
| **TD-04** | CSS de módulos importado globalmente (`217,9 kB`) + tokens `hsl(undefined)` e duplicatas | **High** | Design System / Perf | `apps/web/src/index.css:1-2,54-66` | P | Wave 2 |
| **TD-05** | Ausência de `ErrorBoundary` global e por módulo lazy | **High** | Arquitetura / Resiliência | `apps/web/src/App.tsx:105-126` | P | Wave 1 |
| **TD-06** | 23 God components acima de 1.000 LOC (pico 2.440 LOC em `CrmShell.tsx`) | **Medium** | Arquitetura | Inventário `02-frontend-architecture-audit.md` | G | Wave 1 / 2 |
| **TD-07** | Polling sobreposto sem `AbortController` e clocks de 500ms no topo em Mascot Racer | **Medium** | State / Perf | `MascotRacerStageView.tsx:37-59`, `MascotRacerParticipantView.tsx:142-162` | P | Wave 3 |
| **TD-08** | Texturas Three.js clonadas/criadas sem `dispose()` explícito | **Medium** | Performance / GPU | `MascotRacerThreeCanvas.tsx:206-232,386` | P | Wave 4 |
| **TD-09** | `e2e/mascot-racer-v3-renderer.spec.ts` aceita Three OU fallback no caminho principal | **Medium** | Testes | `e2e/mascot-racer-v3-renderer.spec.ts:111-119` | P | Wave 7 |
| **TD-10** | Primitivos ausentes em `packages/ui` (`Input`, `Select`, `Table`, `Toast`, `EmptyState`, `Skeleton`) | **Medium** | Design System | `packages/ui/src/` | M | Wave 2 |
| **TD-11** | `h1: null` em `/settings` e `/word-cloud` (offline) + ausência de `axe-core` no CI | **Medium** | Acessibilidade | `evidence/baseline-metrics.json` | P | Wave 5 |
| **TD-12** | Normalização de URLs `//host` em `DocMarkdownRenderer.tsx` | **Low** | Segurança | `DocMarkdownRenderer.tsx:3-6,126-130,169-199` | P | Wave 1 |
| **TD-13** | Waits fixos de 200–250ms em `e2e/mascot-racer-v34-art-assets.spec.ts` | **Low** | Testes | `e2e/mascot-racer-v34-art-assets.spec.ts:77-100` | P | Wave 7 |
| **TD-14** | Avisos Rollup de `@__PURE__` em `zod/v4/core/*` | **Low** | Build | Log `vite build` | P | Wave 4 |
| **TD-15** | Acessibilidade de shell/pareamento (`FeatureGuard` foco/alert, `SessionQRCode` status, `StageView` blackout/ended `aria-live`) | **High** | Acessibilidade | `audit-report-599fb08-historical.md` (`UXA-01..03, 09, 20`) | P | Wave 1 |
| **TD-16** | Reduced motion em word-by-word reveal / progressive steps e anúncios live secundários (polls, fullscreen, skip link) | **Medium** | Acessibilidade | `audit-report-599fb08-historical.md` (`UXA-04..06, 08, 10..15, 19`) | M | Wave 5 |
