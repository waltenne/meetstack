# 06 — Execution Roadmap

- **Data:** 2026-12-09
- **Princípio Orientador:** Sequenciamento orientado a evidências — estabilizar CI/Segurança primeiro, eliminar vulnerabilidades `devDependencies` (CRITICAL/HIGH) na Fase 2, consolidar compilador/frontend na Fase 3, e executar migração atômica para **Node.js 26 Active LTS** na Fase 4, encerrando com homologação independente e governança na Fase 5.

---

## 1. Ajustes Recomendados no Roadmap Original

O roadmap base (`Fases 1 → 5`) é **totalmente preservado**, com 3 refinamentos técnicos comprovados pelas evidências da Fase 0:

1. **Fase 1 (PRs `#4`, `#5`, `#7`, `#8`, `#9`):**
   - Mesclar `#7` e `#9` primeiro (já 100% verdes).
   - Corrigir pinagem de SHA em `demo-showcase.yml` ao integrar `#4`.
   - **Agrupar `#5` + `#8` + `github/codeql-action/upload-sarif`** em um único PR para `v4.39.5` (eliminando a quebra mútua e a descontinuação do CodeQL v3 em dez/2026) e fechar os PRs individuais `#5` e `#8`.
2. **Fase 2 (PRs `#10`, `#11` + Remediação de Segurança `vitest`):**
   - **Priorizar `#11` antes de `#10`** (ou corrigir imediatamente) porque `#11` já elimina **4 advisories de segurança** (`cross-spawn 7.0.6→7.1.2` [1 CRITICAL + 2 HIGH] e `minimatch 11.0.9→11.0.10` [1 LOW]), requerendo apenas a remoção da diretiva obsoleta `// @ts-expect-error` em `PresentationCreateModal.tsx:799`.
   - **Incluir PR complementar de segurança na Fase 2** para unificar `vitest` para `^4.1.12` nos 9 workspaces ainda em `3.x`, eliminando **5 advisories adicionais** (2 CRITICAL `tinypool` + 3 MODERATE `vitest`/`@vitest/mocker`), reduzindo o total de advisories dev de **10 para 1** (apenas `esbuild` transitivo em `drizzle-kit`).
   - Integrar `#10` (13 deps de produção) com validação real de Redis, S3 (`make storage-smoke`), Helmet, i18n, Mermaid e E2E.
3. **Fase 4 (PRs `#3`, `#6`, `#13`):**
   - Confirmado que **Node 26 é Active LTS** desde 28/10/2026 (EOL 30/04/2029) e Node 22 entra em EOL em 30/04/2027.
   - Executar `#3`, `#6` e `#13` como **migração atômica única** incluindo: substituição de `RUN corepack enable` por instalação pinada de `pnpm@10.34.9` nos Dockerfiles, atualização de `node-version: 26` nos workflows CI/Security/Release/Demo, atualização de `@types/node` para `26.x`, adição de `"engines": { "node": ">=26.0.0 <27.0.0", "pnpm": ">=10.34.9 <11.0.0" }` e `.nvmrc`.

---

## 2. Sequência Detalhada de Execução (Fases 1 a 5)

| Fase       | Escopo / PRs                                                                                       | Ação                                                            | Agentes Sugeridos                                                | Portões de Validação Obrigatórios                                                                                                            | Critério de Rollback                                                     |
| ---------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Fase 1** | `#7`, `#9`, `#4` (fix SHA), `#5`+`#8`+`upload-sarif` (group v4.39.5)                               | Estabilizar CI/CD e remover CodeQL v3 (EOL dez/2026)            | Antigravity + OpenCode                                           | `MeetStack CI` + `MeetStack Security` (CodeQL SAST + Trivy api/web + SARIF upload) 100% verdes                                               | `git revert` atômico por PR de workflow                                  |
| **Fase 2** | `#11` (fix `TS2578`), PR de unificação `vitest@^4.1.12`, `#10` (13 prod deps)                      | Eliminar 9/10 advisories dev e atualizar produção (minor/patch) | Codex (lockfile/deps) + Antigravity (UI/E2E) + OpenCode (testes) | Todos os 7 portões + `pnpm audit --prod` (0) + `pnpm audit` (0 critical/high) + `make storage-smoke` + `pnpm test:e2e`                       | Reverter `package.json` + `pnpm-lock.yaml` (+ linha 799 no `#11`) juntos |
| **Fase 3** | `#12` (`lucide-react` 1.88.0), `#14` (`typescript` 6.0.3 — fix `tsconfig` `"types"`)               | Consolidar ícones v1 e migrar compilador para TS 6              | Antigravity (frontend/E2E) + Codex (`tsconfig`/realtime)         | Todos os 7 portões + auditoria visual/a11y CRM/Interactions + build `.d.ts` + Docker builds api/web + `pnpm test:e2e`                        | Reverter manifests, `tsconfig*` e lockfile em commit único               |
| **Fase 4** | `#3` + `#6` + `#13` + workflows `node-version: 26` + `engines`/`.nvmrc`                            | Migração atômica para Node.js 26 Active LTS (sem Corepack)      | Codex (Docker/API/runtime) + Antigravity (Web/CI/E2E)            | Todos os 7 portões + Docker Compose full smoke (PG/Redis/RustFS/API/Web) + Trivy api/web + Socket.IO + LibreOffice convert + `pnpm test:e2e` | Restaurar digests anteriores das imagens e reverter PR atômico           |
| **Fase 5** | QA Independente + Governança (`.github/dependabot.yml`, labels, ruleset `main`, Dependabot Alerts) | Homologação final e blindagem de governança                     | Claude (QA independente) + Antigravity + OpenCode                | Regressão completa v0.1.0 + validação de ruleset/Dependabot + relatório final                                                                | Reverter ajustes de governança independentemente do código               |

---

## 3. Política de Merge e Rebase

- **Nunca** mesclar dois PRs que tocam `pnpm-lock.yaml` ou `.github/workflows/security.yml` sem rebase intermediário e reexecução integral do CI.
- **Preservar `pnpm.overrides`** (`ws`, `engine.io`) em todas as fases; na Fase 2, avaliar restringir para faixas com limite superior (`>=8.23.0 <9.0.0`, `>=6.6.13 <7.0.0`).
- **Commits e Releases:** Todos os PRs mantêm prefixo `chore(deps)`, `chore(ci)` ou `chore(docker)`, não disparando releases automáticos indesejados via `scripts/release-semver.mjs`. Caso seja desejado publicar um patch de segurança/manutenção (`v0.1.1`) ao final do ciclo, fazê-lo explicitamente na Fase 5 com commit `fix(...)` ou `workflow_dispatch`.
