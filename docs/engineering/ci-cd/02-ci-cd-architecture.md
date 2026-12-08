# 02 — Arquitetura de CI/CD

## 1. Fluxo End-to-End

```mermaid
flowchart LR
    C["Commit (Conventional Commits)"] --> PR["PR / MR para main"]
    PR --> CI["ci.yml (Semantic PR + ci-reusable.yml)"]
    CI -->|Todos os gates verdes| M["Squash Merge em main"]
    M --> REL["release.yml (somente refs/heads/main)"]
    REL --> GATE["ci-reusable.yml (mesmo GITHUB_SHA)"]
    GATE -->|Aprovado| SEM["scripts/release-semver.mjs"]
    SEM --> GH["GitHub Release + Tag vX.Y.Z"]
```

## 2. Separação de Responsabilidades dos Workflows

| Workflow                            | Trigger                                                             | Responsabilidade                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci-reusable.yml` | `workflow_call`                                                     | Fonte única da verdade dos quality gates: formatação, lint, docs, i18n, typecheck, testes unitários/integração, orquestração, build, Docker Compose config, build de imagens Docker e smoke test com cleanup.     |
| `.github/workflows/ci.yml`          | `pull_request` (`main`), `push` (`main`, `release/*`)               | Valida título SemVer do PR (`semantic-pr`) e invoca `ci-reusable.yml`.                                                                                                                                            |
| `.github/workflows/release.yml`     | `push` (`main`), `workflow_dispatch` (restrito a `refs/heads/main`) | Invoca `ci-reusable.yml` como pré-requisito obrigatório (`needs: [ci-gate]`) e, somente após aprovação no mesmo `GITHUB_SHA`, calcula a versão via `scripts/release-semver.mjs` e publica a tag + GitHub Release. |
| `.github/workflows/security.yml`    | `push` (`main`), `pull_request` (`main`), `schedule` semanal        | Executa Secret Scanning (`gitleaks`), SAST (`CodeQL`), auditoria de dependências (`pnpm audit`) e scanning de imagens Docker (`Trivy`).                                                                           |

## 3. Garantias Estruturais

- **Impossibilidade de release não homologada:** `release.yml` chama `ci-reusable.yml` no mesmo commit `GITHUB_SHA` tanto em `push` quanto em `workflow_dispatch`. Se qualquer gate falhar, o job `publish-release` não executa.
- **Restrição estrita à `main`:** o job `verify-branch` e a condição `if: github.ref == 'refs/heads/main'` impedem publicação manual a partir de qualquer outra branch.
- **Proteção contra concorrência:** `concurrency: { group: release-main, cancel-in-progress: false }` serializa execuções na `main` para evitar corrida na criação de tags.
- **Imutabilidade de Actions:** 100% das Actions são fixadas por commit SHA de 40 caracteres verificado via `git ls-remote`.
- **Menor privilégio e timeouts:** `permissions` mínimas por workflow/job e `timeout-minutes` explícito em todos os jobs.
