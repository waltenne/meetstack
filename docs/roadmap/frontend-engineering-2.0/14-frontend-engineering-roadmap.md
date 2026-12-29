# 14 — Frontend Engineering 2.0 Roadmap (Waves 1–7)

> Nenhum incremento de versão SemVer é pré-determinado aqui. O versionamento segue estritamente o **Release Engineering 2.0** (PR-based, Conventional Commits).
>
> **Diretriz oficial de evolução visual:** este programa segue a [Visual Identity Preservation Policy](../../design/visual-identity-preservation-policy.md) — evolução incremental da experiência visual existente, sem redesign completo.

## Wave 1 — Frontend Architecture, Session Isolation & Application Shell _(Em conclusão)_

- **Escopo:** `AppErrorBoundary`/`ModuleErrorBoundary`, correção de isolamento de sessão (`StageView` / `PresentationShell`), pareamento remoto seguro de uso único (`POST /api/presentations/:code/pair` e `/pair/exchange`), autorização de notas do apresentador na origem, normalização `//host` em `DocMarkdownRenderer`, integração do Route/Navigation Registry e remediação de acessibilidade dos fluxos modificados (`TD-15`).
- **Problemas:** TD-01, TD-02, TD-05, TD-12, TD-15, acoplamento em `App.tsx`/`Sidebar.tsx`.
- **Critérios de aceite:** Zero crash global em erro simulado de rota; zero fallback cruzado de deck; zero `hostToken` em query string; pareamento atômico com TTL e revogação; E2E real aprovado; `typecheck`, `test` e `build` verdes.
- **GO/NO-GO:** Aprovação do mantenedor após auditoria independente final e Draft PR verde.

## Wave 2 — Design System & Component Engineering

- **Diretriz visual:** orientada pela [Visual Identity Preservation Policy](../../design/visual-identity-preservation-policy.md). Não iniciar antes de autorização explícita após a conclusão da Wave 1.
- **Escopo:** Limpeza de `apps/web/src/index.css` (remover `hsl(undefined)`, duplicatas e `@import` global de CSS de módulos) + primitivos faltantes em `packages/ui` (`Input`, `Select`, `Table`, `Toast`, `EmptyState`, `Skeleton`) + início da decomposição de `UsersAdminPanel` e `SettingsAdminPanels`.
- **Problemas:** TD-04, TD-06, TD-10.
- **Critérios de aceite:** CSS global `<= 210.000 bytes raw` (limite intermediário aprovado pelo mantenedor; meta `< 100.000 bytes raw` mantida para a Wave 4); 6 famílias de temas × Light/Dark preservadas; zero `hsl(undefined)` no bundle; primitivos com testes unitários.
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
