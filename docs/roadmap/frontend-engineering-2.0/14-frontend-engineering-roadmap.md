# 14 — Frontend Engineering 2.0 Roadmap (Waves 1–7)

> Nenhum incremento de versão SemVer é pré-determinado aqui. O versionamento segue estritamente o **Release Engineering 2.0** (PR-based, Conventional Commits).

## Wave 1 — Frontend Architecture, Session Isolation & Application Shell *(Recomendada como primeira Wave)*
- **Escopo:** `AppErrorBoundary`/`ModuleErrorBoundary`, correção de isolamento de sessão (`StageView` / `PresentationShell`), substituição de `hostToken` em URL, normalização `//host` em `DocMarkdownRenderer` e extração inicial do Navigation Registry.
- **Problemas:** TD-01, TD-02, TD-05, TD-12, acoplamento em `App.tsx`/`Sidebar.tsx`.
- **Critérios de aceite:** Zero crash global em erro simulado de rota; zero fallback cruzado de deck; zero `hostToken` em query string; `typecheck`, `test` e `build` verdes.
- **GO/NO-GO:** Aprovação do mantenedor após revisão da Wave 0.

## Wave 2 — Design System & Component Engineering
- **Escopo:** Limpeza de `apps/web/src/index.css` (remover `hsl(undefined)`, duplicatas e `@import` global de CSS de módulos) + primitivos faltantes em `packages/ui` (`Input`, `Select`, `Table`, `Toast`, `EmptyState`, `Skeleton`) + início da decomposição de `UsersAdminPanel` e `SettingsAdminPanels`.
- **Problemas:** TD-04, TD-06, TD-10.
- **Critérios de aceite:** CSS global < 100 kB; zero `hsl(undefined)` no bundle; primitivos com testes unitários.
- **GO/NO-GO:** Wave 1 integrada e CI verde.

## Wave 3 — State Management & Data Lifecycle
- **Escopo:** Serialização de polling + `AbortController`, isolamento de clocks de 500ms em Mascot Racer, fatiamento de contextos amplos (`UserPreferencesContext`, `CapabilitiesContext`) e padronização de banner offline/local-unavailable.
- **Problemas:** TD-07, cascata de 8 erros de console 401/404 offline.
- **Critérios de aceite:** Zero overwrite por respostas fora de ordem; redução mensurável de re-renders.
- **GO/NO-GO:** Wave 2 integrada.

## Wave 4 — Frontend Performance & Resource Optimization
- **Escopo:** `manualChunks` em `vite.config.ts`, lazy loading de namespaces i18n, sub-imports sem barrels pesados, `dispose()` explícito de texturas em `MascotRacerThreeCanvas.tsx`.
- **Problemas:** TD-03, TD-08, TD-14.
- **Critérios de aceite:** Entry JS `index-*.js` < 500 kB raw; `renderer.info.memory.textures` estável após múltiplos ciclos.
- **GO/NO-GO:** Comparação antes/depois contra `07-performance-baseline.md`.

## Wave 5 — Responsive Experience & Accessibility (WCAG 2.2 AA)
- **Escopo:** `<h1>` em todas as rotas (`/settings`, `/word-cloud`), skip-link, `aria-live` para eventos ao vivo, focus-trap/restore em modais e touch targets >= 44px fora de `[data-density-surface]`.
- **Problemas:** TD-11.
- **Critérios de aceite:** Zero violações críticas/sérias no `axe-core` nos fluxos principais.
- **GO/NO-GO:** Wave 2 concluída.

## Wave 6 — Realtime Experience & Resilience
- **Escopo:** Indicador unificado de conectividade (Online Local / Reconectando / Servidor Indisponível), testes de queda de internet externa vs servidor LAN, recovery idempotente de sessão.
- **Critérios de aceite:** Recuperação sem perda de estado em desconexões simuladas.
- **GO/NO-GO:** Waves 1 e 3 integradas.

## Wave 7 — Testing Strategy & Frontend Certification
- **Escopo:** Endurecer `mascot-racer-v3-renderer.spec.ts`, remover waits fixos em `mascot-racer-v34-art-assets.spec.ts`, adicionar gate de bundle budget e smoke `axe-core` no CI.
- **Problemas:** TD-09, TD-13, cobertura de componentes.
- **Critérios de aceite:** CI verde com novos gates sem testes flaky.
- **GO/NO-GO:** Todas as Waves anteriores certificadas.
