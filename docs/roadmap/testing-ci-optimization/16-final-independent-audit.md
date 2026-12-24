# Auditoria independente final (Read-Only)

Fase 2B — avaliação independente conduzida em modo **read-only** sobre a implementação completa na branch `perf/testing-ci-optimization`.

## Veredito do auditor independente: **GO WITH RESERVATIONS**

### Pontos verificados e aprovados

1. **Consolidação de CI/CD e Build Once (`.github/workflows/ci-reusable.yml`, `ci.yml`, `release.yml`)**:
   - Grafo de 11 responsabilidades com paralelismo real após `detect-changes` (`static-quality`, `unit-contract-component`, `build`, `integration-tests`).
   - Build Once validado com checksums SHA-256, digests OCI e label `org.opencontainers.image.revision=<SHA>`.
   - Governança de release preservada (`semantic-pr`, `release-preview`, `release.yml` intacto).
   - Agregadores `jq -e` estritos em `quality-result` e `security-result`.
2. **Segurança e DAST (`.github/workflows/security.yml`)**:
   - SCA (`pnpm audit --prod --audit-level=high`), Gitleaks v3, CodeQL, Trivy (`CRITICAL,HIGH`) + SBOM CycloneDX e OWASP ZAP (passivo em PR/push e ativo em schedule/`force_full`) contra pilha descartável com teardown garantido (`if: always()`).
3. **Separação de suítes e integridade de relatórios (`scripts/ci/suite-runner.mjs`, `scripts/ci/verify-tests.mjs`, `package.json`)**:
   - 9 suítes independentes + comando agregado `pnpm test`.
   - Paridade de **100% (98/98)** dos arquivos Vitest versionados no Git.
   - Relatório explícito distinguindo `passed`, `failed`, `conditional`, `skipped` e `unexecuted`.
4. **Isolamento E2E (`e2e/settings-iam-closure.spec.ts`, `e2e/presentation-flow.spec.ts`)**:
   - Reutilização de sessão admin sem enfraquecer rate limits, login real do usuário secundário preservado e correção da race condition de teardown em `presentation-flow.spec.ts`.

### Achados e tratamento

| Severidade | Achado                                                                                                                        | Tratamento                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Médio**  | 9 PNGs não relacionados em `docs/assets/docs-2.1/after/` modificados no working tree por execuções locais de E2E              | **Resolvido**: revertidos com `git checkout -- docs/assets/docs-2.1/after/` antes do commit                     |
| **Médio**  | Tag mutável `ghcr.io/zaproxy/zaproxy:stable` no job `dast` de `security.yml`                                                  | Registrado como reserva para pinagem por digest SHA-256 após primeira execução remota confirmada                |
| **Baixo**  | Manifesto de arquivos em `scripts/ci/suite-runner.mjs` sem teste automatizado de paridade com `git ls-files`                  | Mitigado por `verify-tests.mjs` no `integration-tests` (100% do inventário Git); melhoria opcional de follow-up |
| **Baixo**  | Execução paralela de `unit-contract-component` + `pnpm test` completo em `integration-tests` consome minutos extras de runner | Aceito conscientemente para manter feedback rápido sem alongar o caminho crítico                                |
