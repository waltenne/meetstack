# 01 — Current State Assessment

> **SHA:** `599fb08a6a337da7cf08bb8bd4d7c1e29fada0f0` · **Versão manifest:** `0.3.8` (`pnpm release:validate` OK)

## 1. Resumo Executivo

O frontend do MeetStack (`@meetstack/web` + `@meetstack/ui` + camadas `presentation/` de 5 módulos) atingiu maturidade funcional expressiva na camada de **Live Engagement** (Presentations, Quiz, Word Cloud, Live Draw/Raffle, Mascot Racer), com suporte a 3 idiomas (`pt-BR`, `en`, `es`), sistema de temas rico (Appearance 3.0 / Theme Studio), IAM/RBAC no cliente, Portal de Documentação integrado e carregamento sob demanda de rotas de módulo.

Entretanto, a auditoria da Wave 0 evidencia **crescimento orgânico acelerado sem decomposição proporcional**, criando barreiras diretas para a expansão de **Live Engagement → Event OS** (Event Management, CRM, Event Business):

1. **Concentração em God Components:** 73.067 LOC totais de código frontend (`apps/web/src` 27.089 LOC, `packages/ui/src` 3.603 LOC, `modules/*/src` 42.375 LOC TSX/CSS), com **23 arquivos acima de 1.000 LOC** (pico de 2.440 LOC em `CrmShell.tsx` e 2.250 LOC em `RemoteControlView.tsx`).
2. **Bundle inicial acima de 1 MB:** O chunk de entrada `index-DwSaI95W.js` pesa **1.036,67 kB raw (305,41 kB gzip)** e o CSS global `index-CEx3m8qw.css` pesa **217,9 kB**, pois importa globalmente `live-presentation.css` (1.735 LOC) e `quiz-motion.css` em todas as rotas.
3. **Ausência de ErrorBoundary global:** Apenas `CinematicPodium.tsx` possui `PodiumErrorBoundary`. Qualquer erro de renderização em `App.tsx`, rotas lazy ou módulos derruba toda a árvore React.
4. **Riscos de segurança e isolamento de sessão no cliente (High/P1):** Fallback global de deck em `StageView.tsx` com risco de projeção cruzada entre sessões e `hostToken` trafegado em query string e persistido antes de validação em `RemoteControlView.tsx`.
5. **Tokens CSS inconsistentes:** `apps/web/src/index.css` contém declarações duplicadas (`--color-primary`, `--color-accent`) e valores inválidos gerados (`hsl(undefined)` em `--color-primary-dark` e `--color-button-text`).
6. **Testes unitários rápidos, porém cobertura de componentes/a11y/visual rasa:** `@meetstack/web` passa 35/35 testes em 611ms, mas sem testes automatizados de acessibilidade (axe-core), sem regressão visual determinística e com assertions permissivas em testes 3D (`mascot-racer-v3-renderer.spec.ts`).

## 2. Veredito sobre Reescrita

**NÃO é recomendada reescrita completa.** A stack atual (React 19, TypeScript 6, Vite 6, Tailwind CSS 4, Radix/shadcn, Lucide, i18next, Vitest, Playwright) é moderna, saudável e compila em 28,71s com `typecheck` limpo. A evolução deve ser **incremental por Waves**, preservando identidade visual, contratos e entregas de Backend/Release Engineering 2.0.
