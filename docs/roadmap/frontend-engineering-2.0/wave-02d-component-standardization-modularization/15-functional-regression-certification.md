# 15 — Functional Regression Certification (Wave 2D)

- **Candidate Code SHA:** `939f8b2` (built on certified `fa84eb6`; restores baseline `Criar quiz` empty-state CTA in `QuizDashboard.tsx`)
- **Status:** **PASS (all affected gates and Live Quiz responsive E2E 5/5 PASS)**

## 1. Root-Cause Analysis: HTTP 403 on `bootstrapAdminSession`

### Cause

Embedded-server Playwright specs instantiate an in-process Fastify server via `buildServer({ corsOrigin })`, which configures `IdentityService` with `bootstrapToken: process.env.MEETSTACK_BOOTSTRAP_TOKEN` (`apps/api/src/server.ts:376`). When `MEETSTACK_BOOTSTRAP_TOKEN` is present in the test process environment, `POST /api/auth/bootstrap` enforces timing-safe token validation (`packages/core/src/iam/service.ts:231-244`) and returns `403 FORBIDDEN` if the token is missing.

Both test helpers omitted `bootstrapToken` in their bootstrap request payload:

- `apps/api/test/helpers/auth-test-helper.ts`
- `e2e/helpers/engagement.ts`

### Minimal Safe Fix (Zero Security Weakening)

- `apps/api/test/helpers/auth-test-helper.ts`: added optional `bootstrapToken?: string` to credentials; when `status.requiresToken` is true, sends `bootstrapToken: creds.bootstrapToken ?? process.env.MEETSTACK_BOOTSTRAP_TOKEN`.
- `e2e/helpers/engagement.ts`: includes `bootstrapToken: process.env.MEETSTACK_BOOTSTRAP_TOKEN` when defined.
- **Security Controls Preserved:** IAM timing-safe comparison, RBAC, CSRF middleware, rate limiting, and loopback rules were **not** modified or bypassed.

## 2. Test Execution Evidence

| Suite                                 | Command                                                                                                                                                                                                                                                 |     Result     | Details                                                                                                                                                                                         |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5 Previously Blocked Playwright Specs | `MEETSTACK_BOOTSTRAP_TOKEN=test-bootstrap-token-wave2d pnpm exec playwright test e2e/accent-color-experience.spec.ts e2e/appearance-3.0.spec.ts e2e/settings-experience-v2.spec.ts e2e/user-quick-settings.spec.ts e2e/access-control-settings.spec.ts` |    **PASS**    | **26 passed, 0 failed** (44.6s)                                                                                                                                                                 |
| Module Contracts                      | `pnpm test:contract`                                                                                                                                                                                                                                    |    **PASS**    | **9 files / 180 passed** (1.19s)                                                                                                                                                                |
| Security Tests                        | `pnpm test:security`                                                                                                                                                                                                                                    |    **PASS**    | **10 files / 57 passed** (`apps/api` 55 + `packages/core` 2)                                                                                                                                    |
| UI Package Tests                      | `pnpm --filter @meetstack/ui test`                                                                                                                                                                                                                      |    **PASS**    | **6 files / 58 passed**                                                                                                                                                                         |
| Web Shell Tests                       | `pnpm --filter @meetstack/web test`                                                                                                                                                                                                                     |    **PASS**    | **8 files / 41 passed** (652ms)                                                                                                                                                                 |
| Live Presentations Tests              | `pnpm --filter @meetstack/module-live-presentations test`                                                                                                                                                                                               |    **PASS**    | **5 files / 37 passed** (1 file / 3 skipped)                                                                                                                                                    |
| Global Workspace Tests                | `pnpm test`                                                                                                                                                                                                                                             | **19/20 PASS** | Sole failure under heavy parallel host load: `apps/api/test/wave5-observability-performance-certification.test.ts` p95 `263.6ms` vs `<250ms` budget. Re-run in isolation: **3/3 PASS (1.56s)**. |
| Live Quiz Responsive E2E (`939f8b2`)  | `MEETSTACK_BOOTSTRAP_TOKEN=test-bootstrap-token-wave2d pnpm exec playwright test e2e/live-quiz-v21-responsive.spec.ts`                                                                                                                                  |    **PASS**    | **5/5 PASS, 0 FAIL, 0 SKIP** (13.1s; log `/tmp/w2d-rec-quiz-fixed.log`). E2E spec untouched.                                                                                                    |
| Real Stack Integration (Phase E)      | Disposable Docker Compose + PG/Redis/RustFS + Socket.IO + `/api/sessions`                                                                                                                                                                               |    **PASS**    | Bootstrap 403/201/409, login 200/401, Socket.IO handshake 200, session persisted in PostgreSQL.                                                                                                 |

## 3. Frozen Wave 1 / Wave 2 Preservation

- Verified by Independent Audit #3: no frozen Wave 1 or Wave 2 tests were modified, skipped, or weakened.
