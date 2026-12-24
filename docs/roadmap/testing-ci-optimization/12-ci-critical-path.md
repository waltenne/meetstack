# Reestruturação do CI/CD, Caminho Crítico e Build Once

Fase 2B — maximização de paralelismo útil e eliminação de gargalos seriais em `.github/workflows/ci-reusable.yml` e `.github/workflows/security.yml`.

## Grafo de jobs (11 responsabilidades)

1. **Discovery & Scope** (`detect-changes`): classifica diff (`docs_only`, `profile`, `affected`) com fallback seguro para execução integral quando o impacto não pode ser determinado.
2. **Documentation & Governance Validation** (`documentation-validation`): roda em paralelo com `detect-changes` (sempre obrigatório).
3. **Static Quality Checks** (`static-quality`): `format:check`, `lint`, `typecheck` — inicia imediatamente após `detect-changes`.
4. **Unit, Contract, Component & Security Regression Tests** (`unit-contract-component`): roda em paralelo com `static-quality` e `build`.
5. **Build Once** (`build`): compila o workspace (`pnpm build`) e constrói as imagens OCI (`meetstack-api:ci`, `meetstack-web:ci`) com label `org.opencontainers.image.revision=<SHA>`, exportando digests e checksum SHA-256.
6. **Integration Tests** (`integration-tests`): executa o inventário completo contra PostgreSQL 16, Redis 7 e RustFS 1.0.7 em paralelo com `build`.
7. **SAST, SCA & Secret Scanning** (`security.yml`: `codeql`, `dependency-audit`, `secret-scanning`): execução paralela independente.
8. **Container Security & SBOM** (`security.yml`: `container-scan`): Trivy (CRITICAL/HIGH) + SARIF + SBOM CycloneDX para `api` e `web`.
9. **Infrastructure Smoke Tests** (`infra-smoke`): reutiliza as imagens OCI pré-construídas de `build` (verificando SHA-256 e label de revisão) sem rebuild.
10. **E2E** (`e2e-validation`): reutiliza `workspace.tgz` e `images.tar.gz` de `build`, executando Campanha A (PR) e Campanhas A+B (Nightly) sem retries (`PW_RETRIES=0`).
11. **DAST & Quality Gate Aggregation** (`dast`, `quality-result`, `security-result`): DAST OWASP ZAP contra pilha descartável e agregadores estritos (`jq -e`) que bloqueiam em falha, cancelamento ou skip indevido.

## Impacto no caminho crítico

- **Antes (Fase 2A):** `detect-changes` → `quality-and-tests` (lint + typecheck + Vitest + build) → `infra-and-containers` (Docker build + smoke) → `e2e-validation`. O build Docker só começava após o término completo de lint, typecheck e testes.
- **Depois (Fase 2B):** `detect-changes` → `build` (em paralelo com `static-quality`, `unit-contract-component` e `integration-tests`) → `e2e-validation` + `infra-smoke` em paralelo.
- **Build Once:** imagens OCI identificadas por SHA de commit e digest (`docker image inspect`), verificadas por `sha256sum --check` antes do `docker load`. Artefatos de PR não são compartilhados com contextos privilegiados de release.
