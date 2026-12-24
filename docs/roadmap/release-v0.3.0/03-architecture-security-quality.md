# Architecture, Security & Quality Gate Matrix

## 1. Phase 4 — Architecture & Technical Debt

- **Stack:** React, TypeScript, Fastify, PostgreSQL 16 (Drizzle ORM), Redis 7, RustFS (S3), Socket.IO, Docker Compose, Turborepo + pnpm workspaces.
- **Modular Boundaries:** Preserved (`modules/<tool-id>` isolated; shared code in `@meetstack/contracts`, `@meetstack/core`, `@meetstack/ui`, `@meetstack/realtime`).
- **Technical Debt Classification:**
  - **Release Blocker:** Dirty worktree on `ci/release-sync-superseded` (must be cleanly branched & PR-merged).
  - **Pre-Release Recommendation:** Fix `LOW-01` (`stayOnQrEntry` in `live-presentation-service.ts:675-683`); reconcile `130` vs `131` E2E test count typo in `docs/roadmap/global-stabilization/README.md`.
  - **Post-Release Backlog:** Align internal workspace package versions (`0.1.0` vs root `0.2.10`); update `docs/roadmap/README.md` Slidev status; review `.github/skills/impeccable` physical adapter warning.
  - **Accepted Technical Debt:** Ephemeral storage polyfill discards Slidev localStorage on reload (by design for opaque sandbox security).

## 2. Phase 5 — Security & Privacy Assessment

- **Controls Verified:** IAM cookie sessions, RBAC permission registry, CSRF protection, CORS, rate limiting (`critical-rate-limiter`), Slidev runtime opaque origin (`sandbox="allow-scripts"`) + CSP, Secure ZIP validation (`zip-guard`), SSRF & `runtimeBaseUrl` validation (`ssrf-guard`, `slidev-security-hardening.test.ts`), cryptographic `channelId`/`nonce` generation, WebSocket authorization, PII/token redaction in logs (PR #54, #56).
- **Scanner Coverage:**
  - `pnpm audit --audit-level=high` (executed 2026-12-24 on current worktree): **PASS** (`No known vulnerabilities found`).
  - Gitleaks `v8.24.2` (baseline + CI `Release [51575268669]`): **PASS** (`0` leaks across 746.43 MB).
  - Trivy `0.58.2` (`vuln,misconfig`, `CRITICAL,HIGH`, baseline + CI `api` & `web` images): **PASS** (`0` CRITICAL/HIGH).
  - CodeQL JavaScript/TypeScript (CI `Release [51575268669]`): **PASS**.
  - Semgrep `1.106.0` (`p/typescript`, `p/security-audit`, `--severity ERROR`, targeted 5 Slidev security files): **PASS** (`0` findings; coverage explicitly scoped to targeted files, not full-repo).
- **Blocking Security Findings:** **0 CRITICAL, 0 HIGH, 0 MEDIUM**.

## 3. Phase 10 — Quality Gate Matrix

| Gate                                               |       Status        | Evidence / Verification                                                                                                         |
| :------------------------------------------------- | :-----------------: | :------------------------------------------------------------------------------------------------------------------------------ |
| Format check (`pnpm format:check`)                 |      **PASS**       | Verified live on worktree (2026-12-24, exit `0`)                                                                                |
| Typecheck (`pnpm typecheck`)                       |      **PASS**       | Verified live on worktree (20/20 turbo tasks, exit `0`)                                                                         |
| Orchestration tests (`make orchestration-test`)    |      **PASS**       | Verified live on worktree (40/40 passed, exit `0`)                                                                              |
| Dependency audit (`pnpm audit --audit-level=high`) |      **PASS**       | Verified live on worktree (0 vulnerabilities, exit `0`)                                                                         |
| Docs / i18n / README / Workflow validators         |      **PASS**       | Verified live on worktree (`validate-docs`, `validate-i18n` 1365 keys, `validate-readme-parity`, `validate-workflow`, exit `0`) |
| Lint (`pnpm lint`)                                 | **PASS (Baseline)** | Certified in `global-stabilization/README.md` (0 errors)                                                                        |
| Unit tests (`pnpm test`)                           | **PASS (Baseline)** | Certified in `global-stabilization/README.md`                                                                                   |
| Integration tests (`make test-integration`)        | **PASS (Baseline)** | 184 PASS, 20 SKIPPED (conditional env/external tests)                                                                           |
| Build (`pnpm build`)                               | **PASS (Baseline)** | 11/11 turbo tasks PASS                                                                                                          |
| Docker & Storage smoke                             | **PASS (Baseline)** | `make docker-smoke` & `make storage-smoke` PASS                                                                                 |
| E2E Campaign A (`PW_WORKERS=1, PW_RETRIES=0`)      | **PASS (Baseline)** | 131 PASS, 0 FAIL, 0 SKIPPED (`5m10s`) — re-run required on clean PR commit                                                      |
| E2E Campaign B (`PW_WORKERS=2, PW_RETRIES=0`)      | **PASS (Baseline)** | 131 PASS, 0 FAIL, 0 SKIPPED (`3m8s`) — re-run required on clean PR commit                                                       |
