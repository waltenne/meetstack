# 00 — Baseline Técnico (CI/CD & Release Governance)

**Data:** 2026-12-08  
**Branch auditada:** `release/v0.1.0`  
**Versão em `package.json`:** `0.1.0`  
**Escopo preservado:** Layer 1 (`v0.1.0`) — Live Presentations, Live Draw, Live Quiz, Word Cloud, Mascot Racer e MeetStack Core.

---

## 1. Inventário de Arquivos de CI/CD e Governança (Antes do Hardening)

| Arquivo                            | Estado inicial | Observações                                                                                                                                                                                                                               |
| ---------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci.yml`         | Presente       | Executa `semantic-pr` e `tests-and-build`; usa tags mutáveis (`@v4`, `@v5`); sem timeouts, sem auditoria de dependências, sem secret scanning, sem validação de i18n nem Docker smoke test.                                               |
| `.github/workflows/release.yml`    | Presente       | Dispara em `push` para `main` e `workflow_dispatch`; executa independentemente do resultado do CI; sem `timeout-minutes`; sem bloqueio explícito de branch em `workflow_dispatch`; lógica SemVer inline no YAML sem testes automatizados. |
| `.github/PULL_REQUEST_TEMPLATE.md` | Presente       | Checklist completo de escopo, quality gates e segurança; faltava orientação explícita de Conventional Commits e Squash Merge.                                                                                                             |
| `.github/ISSUE_TEMPLATE/*`         | Ausente        | Sem templates estruturados para bug report ou feature request.                                                                                                                                                                            |
| `.github/dependabot.yml`           | Ausente        | Sem automação de atualização para `pnpm`, `github-actions` ou `docker`.                                                                                                                                                                   |
| `.github/CODEOWNERS`               | Ausente        | Avaliar sem inventar responsáveis.                                                                                                                                                                                                        |
| `.github/workflows/security.yml`   | Ausente        | Sem CodeQL, gitleaks ou Trivy automatizados.                                                                                                                                                                                              |

---

## 2. Ferramentas e Ambiente Local Disponíveis

| Ferramenta       | Disponibilidade         | Versão / Caminho                                                |
| ---------------- | ----------------------- | --------------------------------------------------------------- |
| `node`           | Disponível              | `v24.15.0` (CI padronizado em Node `22`)                        |
| `pnpm`           | Disponível              | `10.34.9` (`packageManager: pnpm@10.34.9`)                      |
| `docker`         | Disponível              | `29.4.0`                                                        |
| `docker compose` | Disponível              | `v5.1.1`                                                        |
| `gh`             | Disponível              | `/usr/bin/gh`                                                   |
| `python3`        | Disponível              | `/usr/bin/python3`                                              |
| `actionlint`     | Indisponível localmente | Executável via container/CI ou validação estrutural equivalente |
| `gitleaks`       | Indisponível localmente | Configurado no GitHub Actions com SHA imutável                  |
| `trivy`          | Indisponível localmente | Configurado no GitHub Actions com SHA imutável                  |

---

## 3. Baseline de Qualidade Executada

| Gate                                  | Comando                                                                                          | Resultado Baseline                                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatação                            | `pnpm format:check`                                                                              | **PASS**                                                                                                                                                              |
| Lint                                  | `pnpm lint`                                                                                      | **PASS** (0 erros, 45 warnings)                                                                                                                                       |
| Typecheck                             | `pnpm typecheck`                                                                                 | **PASS** (20/20 tarefas Turborepo)                                                                                                                                    |
| Documentação publicada                | `node scripts/validate-docs.mjs`                                                                 | **PASS** (8 docs em `pt-BR` e `en`)                                                                                                                                   |
| Testes unitários e integração         | `pnpm test`                                                                                      | **PASS**                                                                                                                                                              |
| Testes de orquestração                | `make orchestration-test`                                                                        | **PASS** (38/38)                                                                                                                                                      |
| Build de produção                     | `pnpm build`                                                                                     | **PASS** (11/11 tarefas)                                                                                                                                              |
| Validação Docker Compose              | `docker compose --profile local-db --profile local-redis --profile local-storage config --quiet` | **PASS** (5 serviços: `postgres`, `redis`, `rustfs`, `api`, `web`)                                                                                                    |
| Auditoria de dependências prod        | `pnpm audit --prod --audit-level=high`                                                           | **FAIL — 2 vulnerabilidades HIGH** (`ws <8.23.0` via `GHSA-37g9-w4hg-h9qr` e `engine.io <6.6.13` via `GHSA-c8pq-854x-25q2`, transitivas de `socket.io` em `apps/api`) |
| E2E Playwright (`navigation.spec.ts`) | `pnpm exec playwright test e2e/navigation.spec.ts`                                               | **FAIL (5/6)** — seletores legados do MVP (`MeetStack Event OS · MVP`) desatualizados frente à UI `v0.1.0`                                                            |

---

## 4. Inventário de Scripts e Locales i18n

- **Scripts em `scripts/`:** `agents-orchestrator.ts`, `backup.ts`, `backup-verify.ts`, `facade-helper.cjs`, `generate-brand-assets.py`, `generate-mascot-assets.mjs`, `infra-check.ts`, `infra-status.ts`, `mascot-redesign-6.mjs`, `meetstack-slidev-pack.mjs`, `restore-test.ts`, `storage-smoke.ts`, `validate-docs.mjs`, `validate-qa-live.ts`.
- **Namespaces i18n (`apps/web/src/i18n/locales/{pt-BR,en}/`):** 10 arquivos por idioma (`catalog.json`, `common.json`, `docs.json`, `mascotRacer.json`, `navigation.json`, `presentations.json`, `quiz.json`, `raffle.json`, `settings.json`, `wordCloud.json`). Sem script automatizado de paridade de chaves na baseline.
- **Git remotes e tags:** Nenhum remote configurado localmente e nenhuma tag `v*` existente (`git tag -l` vazio).
