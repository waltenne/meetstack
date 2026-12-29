# Wave 0 — Execution Plan (Frontend Engineering 2.0)

> **Programa:** MeetStack — Frontend Engineering 2.0
> **Wave:** Wave 0 — Discovery, Architecture Assessment & Baseline
> **Branch isolada:** `docs/frontend-engineering-2.0-discovery`
> **SHA analisado:** `599fb08a6a337da7cf08bb8bd4d7c1e29fada0f0`
> **Última release validada:** `v0.3.8` (`pnpm release:validate` = `ok: true`, 23 releases, 0 warnings; tag local `v0.4.0` registrada)
> **Escopo:** Exclusivamente discovery, auditoria, profiling, baseline e planejamento. Nenhuma refatoração estrutural, nova feature, remoção de teste ou merge automático foi executado.

## 1. Objetivos da Wave 0

1. Inventariar integralmente o frontend atual (`apps/web`, `packages/ui`, `packages/realtime`, `modules/*`).
2. Auditar Application Shell, Design System, experiência dos 8 módulos, State Management, Realtime/Local-First, Acessibilidade/Responsividade e Estratégia de Testes.
3. Coletar baseline reproduzível de build, bundle/chunks, testes unitários e métricas laboratoriais + screenshots reais via Playwright.
4. Executar auditoria independente read-only via orquestração multiagente Facade (`codex` e `claude` sob política `FREE_ONLY` / Adaptive Model Fallback).
5. Consolidar dívida técnica, backlog priorizado e roadmap detalhado das Waves 1–7 para decisão de GO/NO-GO do mantenedor.

## 2. Governança e Ambiente

- **OS / Runtime:** Linux `x86_64`, Node `v24.15.0`, pnpm `10.34.9`, Vite `6.4.6`, TypeScript `6.0.3`, Vitest `5.1.2`, Playwright `1.66.0`.
- **Integrações preservadas:** Backend Engineering 2.0, Release Engineering 2.0 (SemVer 2.0.0 / PR-based) e perfis de CI/CD existentes.
- **Orquestração Facade:**
  - `a76@wal-desktop` (`agy` / Antigravity): orquestração, discovery, build/Playwright baseline e consolidação documental.
  - `a78@wal-desktop` (`codex` / `fe-audit-perf-sec`): auditoria independente read-only de Performance, Segurança e Testes (concluída — mensagem `m329`).
  - `a77@wal-desktop` (`claude` / `freellm-fallback` / `fe-audit-ux`): auditoria independente read-only de Arquitetura, UI/UX e Acessibilidade (pendente no fechamento desta rodada; registrado conforme Adaptive Model Fallback Protocol).

## 3. Mapa de Entregáveis (`docs/roadmap/frontend-engineering-2.0/`)

| Documento                                                                    | Conteúdo                                                                               |
| :--------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| [00-execution-plan.md](00-execution-plan.md)                                 | Plano de execução, governança, ambiente e mapa de entregáveis da Wave 0                |
| [01-current-state-assessment.md](01-current-state-assessment.md)             | Avaliação executiva do estado atual do frontend e prontidão para Event OS              |
| [02-frontend-architecture-audit.md](02-frontend-architecture-audit.md)       | Inventário de código, God components, acoplamento, lazy loading, build e Three.js      |
| [03-application-shell-audit.md](03-application-shell-audit.md)               | Auditoria de Header, Sidebar, Layouts, Auth, Dashboard, Catálogo, Settings e navegação |
| [04-design-system-audit.md](04-design-system-audit.md)                       | Auditoria de tokens CSS, Tailwind, `packages/ui`, shadcn/ui, temas e divergências      |
| [05-module-experience-matrix.md](05-module-experience-matrix.md)             | Matriz 8 módulos × 12 dimensões de experiência e maturidade                            |
| [06-state-management-audit.md](06-state-management-audit.md)                 | Auditoria de Contexts, estado global vs local, polling, lifecycle e tipos              |
| [07-performance-baseline.md](07-performance-baseline.md)                     | Baseline de build, chunks, métricas laboratoriais Playwright e perfis de dispositivos  |
| [08-responsive-accessibility-audit.md](08-responsive-accessibility-audit.md) | Auditoria WCAG 2.2 AA, teclado, foco, contraste, reduced motion e responsividade       |
| [09-realtime-local-first-audit.md](09-realtime-local-first-audit.md)         | Auditoria Socket.IO, reconexão, LAN local vs internet externa e resiliência offline    |
| [10-testing-strategy-audit.md](10-testing-strategy-audit.md)                 | Inventário de testes unitários, componente, E2E, lacunas e alinhamento ao CI/CD        |
| [11-technical-debt-register.md](11-technical-debt-register.md)               | Registro estruturado de dívida técnica por severidade e esforço                        |
| [12-independent-audit.md](12-independent-audit.md)                           | Consolidação da auditoria independente read-only via Facade                            |
| [13-prioritized-backlog.md](13-prioritized-backlog.md)                       | Backlog priorizado (P0–P3) com rastreabilidade para findings                           |
| [14-frontend-engineering-roadmap.md](14-frontend-engineering-roadmap.md)     | Roadmap detalhado das Waves 1–7 com critérios de aceite, quality gates e GO/NO-GO      |
| `evidence/screenshots/`                                                      | Screenshots reais capturados com Playwright (Desktop, Mobile, Stage 1080p, Light/Dark) |
| `evidence/baseline-metrics.json`                                             | Métricas laboratoriais reproduzíveis por rota                                          |
