# 02 — Arquitetura de CI/CD

## 1. Fluxo End-to-End

```mermaid
flowchart LR
    PR["Pull Request"] --> CPI["ci.yml: semantic-pr + release-preview + ci-reusable"]
    CPI --> SUM["Release Preview no Job Summary (estimativa, sem publicar)"]
    PR -->|merge na main| PUSH["push main"]
    PUSH --> PLAN["release.yml / plan: descobre PRs mergeados via API, pagina commits, classifica por PR"]
    PLAN --> DEC{"Impacto"}
    DEC -->|NONE| NONE["Decisão registrada; sem tag/release"]
    DEC -->|PATCH/MINOR/MAJOR| GATES["Matrix por release SHA: ci-reusable.yml + security.yml (force_full, ref=integratedSha)"]
    GATES --> PREP["prepare: gera CHANGELOG, release notes PT-BR/EN, manifesto, índices, READMEs, versão, metadados, release-state"]
    PREP --> VAL["validate-release-docs + validadores docs/i18n/README + versão semântica"]
    VAL --> PUB["publish idempotente: tag no integratedSha + GitHub Release com marcador"]
    PUB --> SYNC["Branch/PR release-sync/vX.Y.Z (compatível com Rulesets; sem bypass)"]
    SCHED["schedule / workflow_dispatch"] --> PLAN
```

## 2. Separação de Responsabilidades dos Workflows

| Workflow                             | Trigger                                                                                                              | Responsabilidade                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.github/workflows/ci.yml`           | `pull_request` (`main`), `push` (`main`, `release/*`), `workflow_dispatch`                                           | Valida título do PR (`semantic-pr`), executa **Release Preview** read-only (commits originais paginados, tipos, impacto, versão estimada, elegibilidade, breaking changes, orientação de Conventional Commits) no Job Summary e chama `ci-reusable.yml`. Nunca publica.                                                                                                                                                               |
| `.github/workflows/ci-reusable.yml`  | `workflow_call` (`ref`, `force_full`, `build_version`)                                                               | Fonte única dos quality gates: `documentation-validation` (índice/catálogo, docs, release docs, README), formatação, lint, i18n, typecheck, testes unitários/integração/orquestração, build, Docker Compose config, build de imagens e smoke test com cleanup. Usa `ref` para validar o SHA exato do release, `force_full` para desabilitar o fast-path docs-only e `build_version` para injetar a versão exibida e metadados Docker. |
| `.github/workflows/security.yml`     | `push` (`main`), `pull_request` (`main`), `schedule`, `workflow_call` (`ref`, `force_full`)                          | Dependency audit (`pnpm audit --prod --audit-level=high`), Secret Scanning (Gitleaks), SAST (CodeQL) e Container Scan (Trivy), reutilizado pelo pipeline de release no SHA exato.                                                                                                                                                                                                                                                     |
| `.github/workflows/release.yml`      | `push` (`main`), `schedule`, `workflow_dispatch` (`main` apenas; `mode=auto\|reconcile`, `dry_run`, `pull_requests`) | Orquestra o lifecycle `PR merged → Discovery → Classification → Version Planning → Preparation → Validation → Publication → Verification`. Planeja todos os PRs pendentes em ordem de merge, valida em matrix no SHA de cada release, gera e valida documentação, publica tag/GitHub Release de forma idempotente e abre PR de sincronização documental.                                                                              |
| `.github/workflows/release-plan.yml` | `workflow_dispatch` (`main`, `mode`, `pull_requests`)                                                                | Dry-run read-only de planejamento/preparação e reconciliação controlada; não escreve no repositório nem publica.                                                                                                                                                                                                                                                                                                                      |

O antigo `release-prepare.yml` (preparação manual de versão/PR de release) foi removido para consolidar uma única estratégia de release.

## 3. Garantias Estruturais

- **Classificação por PR:** `scripts/release/release-lifecycle.mjs` recupera todos os commits originais de cada PR com paginação e falha explicitamente se a API truncar a listagem; `scripts/release/commit-policy.mjs` aplica `MAJOR > MINOR > PATCH > NONE` (breaking sempre MAJOR, inclusive `0.x`).
- **Ordem e eventos perdidos:** os PRs elegíveis são descobertos por estado durável (`release-state.json`, manifesto, marcadores de GitHub Release, ancestralidade de tags), ordenados por `mergedAt`/número e processados sequencialmente. `concurrency: release-main` com `cancel-in-progress: false` serializa execuções; como uma execução reconfigura todo o backlog pendente a partir do estado durável, eventos perdidos, execuções substituídas ou interrompidas são reconciliados na próxima execução (`push`, `schedule` ou `workflow_dispatch`).
- **SHA exato:** cada release planejado carrega `integratedSha` do PR; os gates `ci-gate` e `security-gate` usam matrix e checkout desse SHA (`ref` input) com validação de `HEAD == ref` e `force_full: true`. A publicação verifica ancestralidade na `main` e correspondência de tag/release.
- **Preparação automática:** `scripts/release/release-cli.mjs` (`prepare`/`execute`) evolui `generate-release-docs.mjs` para gerar release notes bilíngues a partir dos commits do PR (fallback determinístico de idioma quando não há nota manual, sem Pendências de tradução inventadas), `CHANGELOG.md`, manifesto, índice, READMEs, catálogo do portal, versão de `package.json`/apps, `release-state.json` e `release-metadata.json`. Contribuidores não precisam preparar versão, tag ou diretório de release.
- **Proteção da `main`:** tags e releases são criados via API com `contents: write`; a persistência documental na `main` ocorre por PR `release-sync/vX.Y.Z` (Ruleset existente exige PR/aprovação), sem bypass, force push ou permissões administrativas.
- **Imutabilidade e menor privilégio:** 100% das Actions externas fixadas por SHA de 40 caracteres; permissões mínimas por job/workflow; timeouts explícitos; `GITHUB_TOKEN` apenas (sem PAT); código de forks nunca é executado em workflow privilegiado.
- **Idempotência:** tag existente no mesmo SHA recupera release ausente; tag em SHA diferente falha; release existente sem marcador correspondente falha; reexecução do mesmo PR não gera novo incremento; decisões NONE não criam tag/release.

## 4. Recuperação e reconciliação

- Reexecutar o workflow ou `workflow_dispatch` com `mode=reconcile` (e opcionalmente `pull_requests`) para reconciliação histórica controlada listada em `docs/releases/release-state.json`.
- Tags estáveis sem GitHub Release são reportadas em `orphanReconciliations` e recuperadas a partir do manifesto no SHA da tag, sem movê-la.
- Falha entre criação da tag e publicação da release: reexecução encontra a tag no SHA esperado e cria a release pendente.
- Falha de Quality Gate: nenhuma tag/release é criada; o estado não avança e a reexecução recalcula o mesmo plano.
