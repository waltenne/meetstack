# 10 — Testing Strategy Audit

## 1. Inventário Atual de Testes

- **Unitários `@meetstack/web` (Vitest 5.1.2):** 7 arquivos, **35/35 PASS em 611ms**:
  - `apps/web/src/components/docs/__tests__/docs.test.ts`
  - `apps/web/test/accent-tokens.test.ts`
  - `apps/web/test/appearance-engine.test.ts`
  - `apps/web/test/catalog.test.ts`
  - `apps/web/test/i18n-languages.test.ts`
  - `apps/web/test/module-domains.test.ts`
  - `apps/web/test/settings-pagination.test.ts`
- **Unitários `packages/ui`:** `engagement-dialogs.test.ts`, `engagement-shells.test.ts`.
- **Unitários de módulos:** `modules/crm/test/` (5), `modules/live-interactions/test/` (6), `modules/live-presentations/test/` (6), `modules/live-raffle/test/` (2), `modules/mascot-racer/test/` (3).
- **E2E (`e2e/`, Playwright 1.66.0):** 36 specs (incluindo `*-evidence.spec.ts` e `*-screenshots.spec.ts` ignorados no config padrão `playwright.config.ts:49`).

## 2. Problemas e Lacunas Identificadas

1. **Assertion permissiva no teste 3D (`e2e/mascot-racer-v3-renderer.spec.ts:111-119`):**
   - Aceita **either** render Three.js **or** fallback 2D no caminho principal — uma regressão permanente no WebGL/Three.js pode passar silenciosamente no CI.
2. **Waits fixos e evidências sem assertion (`e2e/mascot-racer-v34-art-assets.spec.ts:77-100`):**
   - Usa waits fixos de 200–250ms; screenshots de evidência não falham em caso de drift visual.
3. **Ausência de testes de componentes React (DOM/Testing Library):**
   - Os testes unitários de `@meetstack/web` cobrem utilitários e motores de tema/i18n, mas não renderização/interação de `Sidebar`, `SettingsView`, `UsersAdminPanel` ou `FeatureGuard`.
4. **Ausência de gates automatizados de acessibilidade (axe-core) e performance (bundle budget):**
   - Nenhum teste valida orçamento de chunk (`index-*.js < 500 kB`) ou violações WCAG 2.2 AA.

## 3. Diretriz para Wave 7 (Sem Remoção de Testes na Wave 0)

- Preservar todos os testes existentes.
- Endurecer assertions em `mascot-racer-v3-renderer.spec.ts` (separar cenário WebGL real vs fallback forçado) e substituir waits fixos por `expect` de estado.
- Adicionar gate de **bundle budget** no CI e smoke de **acessibilidade (axe-core)** nos perfis já consolidados em `.github/workflows/ci-reusable.yml`.
