# 04 — Gates de Segurança e Qualidade

## 1. Hardening de GitHub Actions

- **Fixação por Commit SHA Imutável (40 caracteres):** todas as Actions em `.github/workflows/*.yml` foram fixadas por SHA dereferenciado verificado via `git ls-remote`:
  - `actions/checkout@11d5960a326750d5838078e36cf38b85af677262` (`v4`)
  - `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020` (`v4`)
  - `actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02` (`v4`)
  - `pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1` (`v4`)
  - `amannn/action-semantic-pull-request@e32d7e603df1aa1ba07e981f2a23455dee596825` (`v5`)
  - `gitleaks/gitleaks-action@ff98106e4c7b2bc287b24eaf42907196329070c7` (`v2`)
  - `aquasecurity/trivy-action@57a97c7e7821a5776cebc9bb87c984fa69cba8f1` (`0.35.0`)
  - `github/codeql-action/*@74c1aea9df7c0f02e9b7bfe4a8935abf2e5e3aa6` (`v3`)
  - `docker/setup-buildx-action@8d2750c68a42422c14e847fe6c8ac0403b4cbd6f` (`v3`)
  - `docker/build-push-action@10e90e3645eae34f1e60eeb005ba3a3d33f178e8` (`v6`)
- **Menor privilégio (`permissions`):** `contents: read` por padrão; no `release.yml`, o job `plan` tem apenas `contents: read`/`pull-requests: read`/`issues: read` (este último para o fallback de eventos de PR no cálculo do SHA integrado), os gates são reutilizáveis com `contents: read`, e `contents: write`/`pull-requests: write`/`actions: write` ficam restritos ao `publish-release` (tags, GitHub Release e PR de sincronização); `security-events: write` é restrito aos jobs de SARIF (`codeql`/`container-scan`). O `ci.yml` de PR tem apenas leitura; `release-preview` nunca publica.
- **Timeouts explícitos:** todo job declara `timeout-minutes`.
- **Sem mascaramento de falhas:** nenhum gate obrigatório usa `continue-on-error: true`.
- **SHA exato:** `ci-reusable.yml` e `security.yml` aceitam `ref` e `force_full`; o pipeline de release roda ambos em matrix no `integratedSha` de cada PR e compara `HEAD` com o `ref` solicitado. `pull_request`/forks nunca rodam com token privilegiado; o código de fork não é executado no `release.yml`.
- **Fonte única de gates:** `ci.yml` e `release.yml` reutilizam `ci-reusable.yml`/`security.yml`; não há pipeline paralelo. O antigo `release-prepare.yml` foi removido.

## 2. Controles de Segurança (`.github/workflows/security.yml` e `.github/dependabot.yml`)

| Controle                       | Ferramenta                                            | Severidade de Bloqueio                       | Frequência               |
| ------------------------------ | ----------------------------------------------------- | -------------------------------------------- | ------------------------ |
| Auditoria de dependências prod | `pnpm audit --prod --audit-level=high`                | `HIGH` e `CRITICAL`                          | PR, push `main`, semanal |
| Secret Scanning                | `gitleaks/gitleaks-action`                            | Qualquer segredo detectado                   | PR, push `main`, semanal |
| SAST                           | `CodeQL (javascript-typescript)`                      | Alertas CodeQL                               | PR, push `main`, semanal |
| Container Image Scanning       | `Trivy` (`meetstack-api` e `meetstack-web`)           | `CRITICAL` e `HIGH` (`ignore-unfixed: true`) | PR, push `main`, semanal |
| Atualização contínua           | `Dependabot` (`npm/pnpm`, `github-actions`, `docker`) | PRs agrupados semanalmente                   | Semanal                  |

## 3. Gates de Aplicação e Infraestrutura (`.github/workflows/ci-reusable.yml`)

1. **Formatação:** `pnpm format:check`
2. **Análise estática:** `pnpm lint`
3. **Documentação publicada e de release:** `node scripts/validate-docs.mjs`, `node scripts/release/validate-release-docs.mjs`, `node scripts/validate-readme-parity.mjs`, `node scripts/build-docs-index.mjs --check`
4. **Paridade i18n (`pt-BR` / `en` e catálogos adicionais):** `node scripts/validate-i18n.mjs`
5. **Tipagem estrita:** `pnpm typecheck`
6. **Testes unitários, integração, realtime, SemVer e lifecycle de release:** `pnpm test` + `make orchestration-test` + testes de `packages/core/test/release-semver.test.ts`, `release-docs.test.ts` e `release-lifecycle.test.ts`
7. **Build de produção:** `pnpm build`
8. **Infraestrutura e Containers:** `docker compose config --quiet`, build de `apps/api/Dockerfile` e `apps/web/Dockerfile`, smoke test da stack essencial (`/health` em API e Web) e cleanup garantido com `if: always()` (`docker compose ... down -v --remove-orphans`).
9. **Segurança no SHA exato:** dependency audit, Gitleaks, CodeQL e Trivy via `security.yml` reutilizado pelo `release.yml`.
10. **Validação pré-publicação:** `validate-release-docs.mjs` (checksums, paridade, segredos, pendências), validadores docs/i18n/README e validação semântica no job `publish-release` antes de criar tag/release.
11. **Evidências:** logs de testes e resumos de release publicados via `actions/upload-artifact`/Job Summary.

## 4. Achado Aberto da Baseline (`pnpm audit --prod`)

Durante a baseline local, `pnpm audit --prod --audit-level=high` reportou **2 vulnerabilidades HIGH** em dependências transitivas de `socket.io` (`apps/api`):

- `ws` (`>=8.0.0 <8.23.0`, correção `>=8.23.0`) — `GHSA-37g9-w4hg-h9qr`
- `engine.io` (`<6.6.13`, correção `>=6.6.13`) — `GHSA-c8pq-854x-25q2`

Por política de transparência e sem mascarar o gate no CI, `dependency-audit` falhará até que essas transitivas sejam atualizadas (ex.: atualização de `socket.io` / `pnpm.overrides` com validação de regressão em realtime).
