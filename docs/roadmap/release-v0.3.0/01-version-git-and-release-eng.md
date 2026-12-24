# Version, Git Discovery, SemVer & Release Engineering Assessment

## 1. Phase 0 — Git & Release Discovery

| Metric                           | Verified Value                                                                                 |
| :------------------------------- | :--------------------------------------------------------------------------------------------- |
| Last Published GitHub Release    | `v0.2.9` (`2026-12-21T13:02:14Z`, SHA `442e5de`)                                               |
| Last Valid Git Tag               | `v0.2.10` (`3ab9c5e` — **orphan tag**, no GitHub Release)                                      |
| Root / API / Web Package Version | `0.2.10` (`packages/*` and `modules/*` at `0.1.0`)                                             |
| `origin/main` HEAD               | `1b5b446` (`Merge pull request #66 from waltenne/ci/release-sync-superseded`)                  |
| Local `main` HEAD                | `3ab9c5e` (**behind `origin/main` by 2 commits**)                                              |
| Current Branch                   | `ci/release-sync-superseded` (`a44c058`)                                                       |
| Worktree Status                  | **DIRTY** — 34 modified tracked files + 9 untracked files/directories                          |
| Open Pull Requests               | `#68` (`chore(ci): bump actions/download-artifact from 7.0.0 to 8...`, Dependabot)             |
| Recent CI/CD Status              | `Release [51575268669]` **FAIL** (`Format check`); `MeetStack Security [51237651710]` **PASS** |

## 2. Phase 1 — Semantic Versioning Assessment

- **Policy:** PR-based SemVer on `main` via `scripts/release/commit-policy.mjs` and `scripts/release/release-cli.mjs`. Docs/test/CI-only changes do not bump versions. In `0.x`, `feat:` triggers a minor bump (`0.2.x` → `0.3.0`), `fix:` triggers a patch bump (`0.2.x` → `0.2.x+1`).
- **Official `pnpm release:plan` Output (non-destructive):**
  - `currentVersion`: `0.2.9`
  - `finalVersion`: `0.2.10`
  - `decision`: `recover-orphan-tag-release` (for tag `v0.2.10` at `3ab9c5e`)
  - PRs `#65`, `#66`, `#67`: `pending-next-run` (local `main` is behind `origin/main`).
- **Official `pnpm release:validate` Output:** `ok: true`, `latestVersion: "0.2.10"`, `releases: 14`, `warnings: []`.
- **Justification for `v0.3.0`:** The uncommitted worktree introduces net-new user-facing capabilities (`FEAT`: Native Slidev Integration, Bridge Protocol `1.1.0`, Universal QR Entry `N+1`, Audience Welcome Screen 3.0, Automatic Title Discovery, Interactive Vue Runtime on Stage/Studio). Once committed on a feature branch and merged to `main` via a `feat(...)` PR, the automation will legitimately compute `0.3.0`.
- **Divergence:** Today, Git `main` does **not** contain the `v0.3.0` features; therefore automation computes `0.2.10` recovery, not `0.3.0`. **Do not manually bump versions.**

## 3. Phase 11 — Release Engineering Assessment

- **Workflows Reviewed (`.github/workflows/`):** `ci.yml`, `ci-reusable.yml`, `release.yml`, `release-plan.yml`, `security.yml`, `demo-showcase.yml`.
- **Root Cause of `Release [51575268669]` Failure:**
  - `Discover PRs, Classify Commits & Plan Releases`: **PASS**
  - `Security Gates (v0.2.10)` (Gitleaks, Trivy API/Web, CodeQL, Production Dependency Audit): **ALL PASS**
  - `Quality Gates (v0.2.10) / Format, Lint, Docs, i18n, Typecheck, Tests & Build`: **FAIL** at step `Format check`
  - Consequence: `Prepare, Validate & Publish Release` was **SKIPPED**, leaving `v0.2.10` as an orphan tag.
- **Idempotency & Concurrency:** `release-lifecycle.mjs` handles orphan tag recovery without moving tags and skips superseded sync branches (PR #66). However, the failing `Format check` on `v0.2.10` must be resolved so the release pipeline is green before merging `v0.3.0`.
