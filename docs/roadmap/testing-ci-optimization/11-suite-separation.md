# Separação efetiva das suítes de teste

Fase 2B — execução independente, determinística e verificável por responsabilidade, mantendo o comando agregado `pnpm test`.

## Arquitetura de suítes

Implementada via `scripts/ci/suite-runner.mjs` e exposta em `package.json`:

| Suíte                   | Comando                 | Escopo                                                                                                     | Relatório JSON                         |
| ----------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **Unit**                | `pnpm test:unit`        | Testes unitários puros em `apps/api`, `packages/core`, `packages/realtime` e `modules/*`                   | `reports/suites/unit/*.json`           |
| **Contract**            | `pnpm test:contract`    | Contratos Zod/DTO em `packages/contracts` (9 arquivos)                                                     | `reports/suites/contract/results.json` |
| **Component**           | `pnpm test:component`   | Componentes e tokens em `packages/ui` e `apps/web` (9 arquivos)                                            | `reports/suites/component/*.json`      |
| **Integration**         | `pnpm test:integration` | Testes com PostgreSQL, Redis, RustFS, TLS, LibreOffice e Slidev (exige env vars de serviços)               | `reports/suites/integration/*.json`    |
| **Security Regression** | `pnpm test:security`    | IAM, RBAC, CSRF, rate-limit, sessões e Slidev security hardening (10 arquivos)                             | `reports/suites/security/*.json`       |
| **Governance**          | `pnpm test:governance`  | Orquestração, SemVer/Release, `scripts/ci/scope.test.mjs`, docs, i18n e workflow validators                | `reports/suites/governance/*.json`     |
| **Performance**         | `pnpm test:performance` | Carga in-process (`layer1-hardening-load`, `quiz-v2-load`) e benchmark runner Python                       | `reports/suites/performance/*.json`    |
| **E2E Smoke**           | `pnpm test:e2e:smoke`   | Caminho crítico Playwright (`r1-infrastructure-smoke`, `navigation`, `phase1b1-security`, `core-iam.real`) | JUnit/Playwright                       |
| **E2E Full**            | `pnpm test:e2e:full`    | Suíte Playwright completa (exclui apenas `*-evidence.spec.ts` e `*-screenshots.spec.ts`)                   | JUnit/Playwright                       |
| **Agregado**            | `pnpm test`             | `turbo run test` (inventário completo + verificação em `scripts/ci/verify-tests.mjs`)                      | `.turbo/results.json`                  |

## Garantia de integridade dos relatórios

`scripts/ci/verify-tests.mjs` valida o inventário completo versionado no Git e emite explicitamente:

```json
{
  "passed": 899,
  "failed": 0,
  "conditional": 5,
  "skipped": 0,
  "unexecuted": 0,
  "suitesExecuted": 98
}
```

- Qualquer suíte obrigatória ausente (`unexecuted > 0`), falha de teardown ou skip indevido (`skipped > 0`) bloqueia o quality gate com exit code diferente de zero.
- Definir `REQUIRE_CONDITIONAL_TESTS=1` torna também os testes condicionais obrigatórios.
