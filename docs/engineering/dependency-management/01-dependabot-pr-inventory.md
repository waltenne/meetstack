# 01 — Dependabot Pull Request Inventory

- **Data da Coleta:** 2026-12-09 (via `gh pr list` / `gh pr view` / `gh pr diff` / `gh api actions/jobs/{id}/logs`)
- **Total de PRs Abertos:** 12 (`#3` a `#14`) — todos de autoria `app/dependabot`, destino `main`, status `MERGEABLE / BLOCKED (REVIEW_REQUIRED)`.

---

## 1. Inventário Consolidado

|   PR    | Título                                                                | Ecossistema    | SemVer                      |                 Arquivos                  | CI / Security                            | Causa Raiz de Falha (se aplicável)                                                                                           |                                        Recomendação                                        |
| :-----: | --------------------------------------------------------------------- | -------------- | --------------------------- | :---------------------------------------: | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------: |
| **#3**  | `chore(docker): bump node from 22-alpine to 26-alpine in /apps/api`   | Docker         | Major (`22 → 26`)           |         1 (`apps/api/Dockerfile`)         | **FAIL** (Docker Smoke + Trivy api)      | `/bin/sh: line 0: corepack: not found` (exit 127) — Node 26 removeu `corepack`                                               |                 **DEFER / FIX** (alinhar LTS 24 ou substituir `corepack`)                  |
| **#4**  | `chore(ci): bump actions/setup-node from 4 to 7`                      | GitHub Actions | Major (`4 → 7.2.0`)         |                4 workflows                | **PASS** (todos verdes)                  | — _(nota: `demo-showcase.yml` usa tag mutável `@v7` sem SHA)_                                                                |                     **FIX → MERGE** (pinar SHA em `demo-showcase.yml`)                     |
| **#5**  | `chore(ci): bump github/codeql-action/init from 3.39.5 to 4.39.5`     | GitHub Actions | Major (`3.39.5 → 4.39.5`)   |            1 (`security.yml`)             | **FAIL** (CodeQL SAST)                   | Mismatch `init` 4.39.5 vs `analyze` 3.39.5                                                                                   |                          **GROUP** (com `#8` + `upload-sarif` v4)                          |
| **#6**  | `chore(docker): bump node from 22-alpine to 26-alpine in /apps/web`   | Docker         | Major (`22 → 26`)           |         1 (`apps/web/Dockerfile`)         | **FAIL** (Docker Smoke + Trivy web)      | `/bin/sh: line 0: corepack: not found` (exit 127)                                                                            |                        **DEFER / FIX** (agrupar com `#3` na Fase 4)                        |
| **#7**  | `chore(ci): bump docker/build-push-action from 6.19.2 to 7.4.0`       | GitHub Actions | Major (`6.19.2 → 7.4.0`)    |   2 (`ci-reusable.yml`, `security.yml`)   | **PASS** (todos verdes)                  | —                                                                                                                            |                                         **MERGE**                                          |
| **#8**  | `chore(ci): bump github/codeql-action/analyze from 3.39.5 to 4.39.5`  | GitHub Actions | Major (`3.39.5 → 4.39.5`)   |            1 (`security.yml`)             | **FAIL** (CodeQL SAST)                   | Mismatch `init` 3.39.5 vs `analyze` 4.39.5                                                                                   |                          **GROUP** (com `#5` + `upload-sarif` v4)                          |
| **#9**  | `chore(ci): bump aquasecurity/trivy-action from 0.35.0 to 0.36.0`     | GitHub Actions | Minor (`0.35.0 → 0.36.0`)   |            1 (`security.yml`)             | **PASS** (todos verdes)                  | —                                                                                                                            |                                         **MERGE**                                          |
| **#10** | `chore(deps): bump the production-dependencies group with 13 updates` | npm (`prod`)   | Minor/Patch (13 pacotes)    |  8 (`7 package.json` + `pnpm-lock.yaml`)  | **PASS** (todos verdes)                  | —                                                                                                                            |                           **MERGE** (após validação local + E2E)                           |
| **#11** | `chore(deps): bump the development-dependencies group with 7 updates` | npm (`dev`)    | Minor/Patch (7 pacotes)     |  9 (`8 package.json` + `pnpm-lock.yaml`)  | **FAIL** (Quality Gates + Trivy api/web) | `PresentationCreateModal.tsx(799,23): error TS2578: Unused '@ts-expect-error'` (por `@types/react` 19.3.3)                   | **FIX** (remover `@ts-expect-error` obsoleto + expandir atualização de `vitest`/dev vulns) |
| **#12** | `chore(deps): bump lucide-react from 0.577.0 to 1.88.0`               | npm (`prod`)   | Major (`0.577.0 → 1.88.0`)  |  8 (`7 package.json` + `pnpm-lock.yaml`)  | **PASS** (todos verdes)                  | — _(61 arquivos consomem `lucide-react`; requer auditoria de ícones removidos/renomeados + E2E visual)_                      |                    **MERGE** (após auditoria de ícones e E2E na Fase 3)                    |
| **#13** | `chore(deps): bump @types/node from 22.20.5 to 26.6.11`               | npm (`dev`)    | Major (`22.20.5 → 26.6.11`) | 11 (`10 package.json` + `pnpm-lock.yaml`) | **PASS** (todos verdes)                  | — _(mas desalinha tipos Node 26 vs runtime Node 22 em CI/Docker)_                                                            |              **DEFER / GROUP** (vincular à decisão de runtime Node na Fase 4)              |
| **#14** | `chore(deps): bump typescript from 5.9.3 to 6.0.3`                    | npm (`dev`)    | Major (`5.9.3 → 6.0.3`)     | 13 (`12 package.json` + `pnpm-lock.yaml`) | **FAIL** (Quality Gates + Trivy api/web) | `packages/realtime/src/envelope.ts(1,28): error TS2591: Cannot find name 'node:crypto'` (mudança de `types` default no TS 6) |    **FIX / DEFER** (ajustar `tsconfig` + compatibilidade `typescript-eslint` na Fase 3)    |

---

## 2. Detalhamento dos Grupos de Dependências (PRs #10 e #11)

### PR #10 — `production-dependencies` (13 pacotes)

| Pacote                          | De         | Para       | SemVer |
| ------------------------------- | ---------- | ---------- | ------ |
| `ioredis`                       | `6.0.0`    | `6.1.1`    | Minor  |
| `@fastify/helmet`               | `13.2.0`   | `13.2.1`   | Patch  |
| `i18next`                       | `27.2.2`   | `27.2.11`  | Patch  |
| `tailwind-merge`                | `3.7.0`    | `3.7.3`    | Patch  |
| `@aws-sdk/client-s3`            | `3.1172.0` | `3.1185.0` | Minor  |
| `@aws-sdk/lib-storage`          | `3.1172.0` | `3.1185.0` | Minor  |
| `@aws-sdk/s3-request-presigner` | `3.1172.0` | `3.1185.0` | Minor  |
| `@radix-ui/react-dialog`        | `1.3.1`    | `1.3.2`    | Patch  |
| `@radix-ui/react-separator`     | `1.2.0`    | `1.2.1`    | Patch  |
| `@radix-ui/react-slot`          | `1.5.0`    | `1.5.1`    | Patch  |
| `@radix-ui/react-tabs`          | `1.2.1`    | `1.2.2`    | Patch  |
| `@radix-ui/react-tooltip`       | `1.4.1`    | `1.4.2`    | Patch  |
| `mermaid`                       | `12.3.0`   | `12.4.1`   | Minor  |

### PR #11 — `development-dependencies` (7 pacotes)

| Pacote              | De        | Para      | SemVer                                                        |
| ------------------- | --------- | --------- | ------------------------------------------------------------- |
| `@playwright/test`  | `1.65.1`  | `1.65.2`  | Patch                                                         |
| `eslint`            | `10.15.0` | `10.16.0` | Minor                                                         |
| `prettier`          | `3.10.1`  | `3.10.2`  | Patch                                                         |
| `typescript-eslint` | `8.73.0`  | `8.74.0`  | Minor                                                         |
| `@types/react`      | `19.3.0`  | `19.3.3`  | Patch _(causa `TS2578` em `PresentationCreateModal.tsx:799`)_ |
| `autoprefixer`      | `10.6.2`  | `10.7.1`  | Minor                                                         |
| `postcss`           | `8.5.33`  | `8.5.34`  | Patch                                                         |

---

## 3. Resumo de Checks e Observações de CI

- **Avisos de Deprecação Ativos nos Logs de CI:**
  1. `CodeQL Action v3 will be deprecated in December 2026` — urgência imediata para agrupar PRs `#5` + `#8` + `upload-sarif` v4 na Fase 1.
  2. `Node.js 20 is deprecated` nos runners GitHub Actions para `actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-artifact@v4`, `pnpm/action-setup@v4`, `docker/build-push-action@v6`, `docker/setup-buildx-action@v3` e `github/codeql-action/upload-sarif@v3`.
- **Consequência em cascata nos checks Trivy:** Nos PRs `#11` e `#14`, os jobs `Container Image Scan (Trivy - api/web)` falharam durante o `docker build` (erro de compilação TypeScript) antes do Trivy executar, fazendo o step `always()` de `upload-sarif` falhar com `Path does not exist: trivy-api.sarif`.
