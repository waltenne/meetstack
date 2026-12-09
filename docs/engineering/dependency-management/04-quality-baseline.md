# 04 — Quality Baseline

- **Data da Execução:** 2026-12-09
- **Commit Base:** `81da747` (`main`)
- **Ambiente Local:** Linux, Node.js `v24.15.0`, pnpm `10.34.9`
- **Política da Fase 0:** Execução fiel sem modificações de código-fonte e sem correção de falhas preexistentes.

---

## 1. Resultados dos Quality Gates

|  #  | Gate                                | Comando Executado                                                                                |   Exit Code    | Duração (Cached / Uncached) |  Resultado  | Observações                                                                               |
| :-: | ----------------------------------- | ------------------------------------------------------------------------------------------------ | :------------: | :-------------------------: | :---------: | ----------------------------------------------------------------------------------------- |
|  1  | **Instalação Determinística**       | `pnpm install --frozen-lockfile`                                                                 |      `0`       |            `1s`             |  **PASS**   | Lockfile íntegro e determinístico                                                         |
|  2  | **Formatação (Prettier)**           | `pnpm format:check`                                                                              |      `0`       |            `6s`             |  **PASS**   | 100% em conformidade                                                                      |
|  3  | **Análise Estática (ESLint v10)**   | `pnpm lint`                                                                                      |      `0`       |            `6s`             |  **PASS**   | 0 erros / 0 warnings bloqueantes                                                          |
|  4  | **Documentação Publicada**          | `node scripts/validate-docs.mjs`                                                                 |      `0`       |            `<1s`            |  **PASS**   | 8 docs verificados (`pt-BR`, `en`) + paridade README OK                                   |
|  5  | **Paridade Bilíngue README**        | `node scripts/validate-readme-parity.mjs`                                                        |      `0`       |            `<1s`            |  **PASS**   | `README.md` e `README.pt-BR.md`: 17 H2, 64 links locais, 6 âncoras, 16 imagens, 1 Mermaid |
|  6  | **Paridade i18n**                   | `node scripts/validate-i18n.mjs`                                                                 |      `0`       |            `<1s`            |  **PASS**   | 10 namespaces, 864 chaves pareadas (`pt-BR` / `en`)                                       |
|  7  | **TypeScript Strict (`typecheck`)** | `pnpm exec turbo run typecheck --force`                                                          |      `0`       |        `0s` / `34s`         |  **PASS**   | Todos os workspaces compilados sem erro                                                   |
|  8  | **Testes Unitários & Integração**   | `pnpm exec turbo run test --force`                                                               |      `0`       |        `0s` / `32s`         |  **PASS**   | 20/20 tasks Turbo; **52 arquivos / 356 testes passaram**; 5 arquivos / 27 testes skipped  |
|  9  | **Orquestração Multiagente**        | `make orchestration-test`                                                                        |      `0`       |            `2s`             |  **PASS**   | 2 arquivos, **38/38 testes passaram** (16 + 22)                                           |
| 10  | **Build de Produção (Monorepo)**    | `pnpm exec turbo run build --force`                                                              |      `0`       |        `0s` / `53s`         |  **PASS**   | Build completo sem erro                                                                   |
| 11  | **Docker Compose Config**           | `docker compose --profile local-db --profile local-redis --profile local-storage config --quiet` |      `0`       |            `<1s`            |  **PASS**   | Sintaxe e variáveis efêmeras válidas                                                      |
| 12  | **Auditoria de Produção**           | `pnpm audit --prod --audit-level=high`                                                           |      `0`       |            `<1s`            |  **PASS**   | 0 vulnerabilidades em produção                                                            |
| 13  | **Auditoria Completa (incl. Dev)**  | `pnpm audit --json`                                                                              | `1` (expected) |            `<1s`            | **FINDING** | 10 advisories em `devDependencies` (3 critical, 2 high, 4 moderate, 1 low)                |
| 14  | **Integridade da Working Tree**     | `git status --short`                                                                             |      `0`       |            `<1s`            |  **PASS**   | Nenhuma alteração colateral após toda a suíte                                             |

---

## 2. Detalhamento da Suíte de Testes (`pnpm exec turbo run test --force`)

| Workspace                                    | Arquivos Passados | Arquivos Skipped | Testes Passados | Testes Skipped |
| -------------------------------------------- | :---------------: | :--------------: | :-------------: | :------------: |
| `@meetstack/contracts`                       |         1         |        0         |        5        |       0        |
| `@meetstack/ui`                              |         2         |        0         |       31        |       0        |
| `@meetstack/realtime`                        |         1         |        0         |        2        |       0        |
| `@meetstack/core`                            |        15         |        2         |       128       |       20       |
| `@meetstack/module-crm`                      |         1         |        0         |        3        |       0        |
| `@meetstack/module-mascot-racer`             |         1         |        0         |        3        |       0        |
| `@meetstack/module-live-interactions`        |         6         |        0         |       37        |       0        |
| `@meetstack/module-live-presentations`       |         4         |        1         |       22        |       3        |
| `@meetstack/module-live-raffle`              |         2         |        0         |       11        |       0        |
| `@meetstack/web`                             |         1         |        0         |        2        |       0        |
| `@meetstack/api`                             |        18         |        2         |       112       |       4        |
| **Total Monorepo**                           |      **52**       |      **5**       |     **356**     |     **27**     |
| **Orquestração (`make orchestration-test`)** |       **2**       |      **0**       |     **38**      |     **0**      |

### Análise dos Testes Skipped (Comportamento Local-First Esperado)

Os 5 arquivos / 27 testes marcados como `skipped` correspondem a testes de integração que exigem serviços externos ativos (PostgreSQL, Redis, RustFS/S3, LibreOffice ou TLS) conforme arquitetura Local-First documentada no `AGENTS.md`:

- `@meetstack/core`: `cache.test.ts` (2), `storage.test.ts` (1), `storage-file-repository.test.ts` (1), `presentation-persistence.test.ts` (3), `session-domain-guards.test.ts` (1), `persistence.test.ts` (10), `tls-integration.test.ts` (2).
- `@meetstack/module-live-presentations`: `document-converter.test.ts` (3).
- `@meetstack/api`: `presentation.test.ts` (1), `presentation-import.test.ts` (1), `raffle-postgres.test.ts` (1), `storage-integration.test.ts` (1).

---

## 3. Conclusão do Quality Baseline

- **Falhas preexistentes em `main`:** **Nenhuma** nos 12 gates de qualidade/build/infraestrutura.
- **Drift de ambiente detectado:** O ambiente local executa Node.js `v24.15.0` enquanto CI e Dockerfiles executam Node.js `22`. Apesar de todos os gates passarem em ambos, a ausência de campo `engines` no `package.json` mascara divergências entre máquinas locais e CI.
- **Testes E2E (`pnpm test:e2e`):** Não executados na Fase 0 para preservar o estado efêmero e evitar subir servidores; obrigatórios como gate de homologação nas Fases 2, 3 e 4 (especialmente para `lucide-react` v1 e `production-dependencies`).
