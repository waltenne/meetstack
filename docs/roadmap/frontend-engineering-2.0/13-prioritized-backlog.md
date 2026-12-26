# 13 — Prioritized Backlog

| Prioridade | ID | Item | Origem | Wave |
| :---: | :--- | :--- | :--- | :---: |
| **P1** | FE-01 | Remover fallback global de deck e restringir notas (`N`) ao apresentador autenticado | TD-01 / `a78` | Wave 1 / 6 |
| **P1** | FE-02 | Eliminar `hostToken` de query strings e validar antes de persistir | TD-02 / `a78` | Wave 1 / 6 |
| **P1** | FE-03 | Adicionar `AppErrorBoundary` e `ModuleErrorBoundary` em `App.tsx` | TD-05 | Wave 1 |
| **P1** | FE-04 | Remover tokens `hsl(undefined)` / duplicatas e isolar CSS de módulos fora de `index.css` | TD-04 | Wave 2 |
| **P1** | FE-05 | Configurar `manualChunks` e lazy-load de namespaces i18n para reduzir entry JS < 500 kB | TD-03 | Wave 4 |
| **P2** | FE-06 | Serializar polling + `AbortController` e isolar clocks de 500ms em Mascot Racer | TD-07 / `a78` | Wave 3 |
| **P2** | FE-07 | Adicionar `dispose()` explícito de texturas em `MascotRacerThreeCanvas` | TD-08 / `a78` | Wave 4 |
| **P2** | FE-08 | Criar Navigation & Route Registry declarativo em `apps/web` preparando Event OS | Shell Audit | Wave 1 |
| **P2** | FE-09 | Padronizar primitivos faltantes em `packages/ui` (`Input`, `Select`, `Table`, `EmptyState`, `Skeleton`, `Toast`) | TD-10 | Wave 2 |
| **P2** | FE-10 | Corrigir `<h1>` ausente em `/settings` e `/word-cloud` e integrar `axe-core` ao E2E | TD-11 | Wave 5 |
| **P2** | FE-11 | Endurecer `mascot-racer-v3-renderer.spec.ts` para exigir frame Three.js real | TD-09 / `a78` | Wave 7 |
| **P3** | FE-12 | Fatiar God components (>1.000 LOC) começando por `UsersAdminPanel`, `Sidebar` e `CrmShell` | TD-06 | Wave 1 / 2 |
| **P3** | FE-13 | Tratar URLs protocol-relative (`//host`) em `DocMarkdownRenderer.tsx` | TD-12 / `a78` | Wave 1 |
| **P3** | FE-14 | Substituir waits fixos em `mascot-racer-v34-art-assets.spec.ts` por assertions de estado | TD-13 / `a78` | Wave 7 |
| **P3** | FE-15 | Eliminar avisos `@__PURE__` do Rollup no bundle | TD-14 | Wave 4 |
| **P1** | FE-16 | Remediação de acessibilidade Wave 1 (`FeatureGuard` foco/`role="alert"`, `SessionQRCode` status, `StageView` pointer `aria-hidden` + blackout/ended `aria-live`) | TD-15 / `UXA-01..03, 09, 20` | Wave 1 |
| **P2** | FE-17 | Reduced motion (`wordReveal` / steps), skip-link, contraste WCAG 2.2 AA e `aria-live` secundário | TD-16 / `UXA-04..06, 08, 10..15, 19` | Wave 5 |
