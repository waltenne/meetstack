# Phase 0 — Version History & Release Audit

Read-only audit of all 24 published Git tags and GitHub Releases (`v0.1.0` through `v0.4.0`). Historical tags and releases were **not** modified.

## Release Inventory & Semantic Classification

| Published | SHA       | Prev      | Summary                                                             | Expected SemVer | Applied  | Divergence                                          |
| --------- | --------- | --------- | ------------------------------------------------------------------- | --------------- | -------- | --------------------------------------------------- |
| `v0.1.0`  | `af4f5ac` | —         | Initial release (#2)                                                | `0.1.0`         | `0.1.0`  | None                                                |
| `v0.1.1`  | `6756290` | `v0.1.0`  | Dep consolidation & security advisories (#18)                       | `0.1.1`         | `0.1.1`  | None                                                |
| `v0.1.2`  | `4df5454` | `v0.1.1`  | Version alignment & Dependabot (#21)                                | `0.1.2`         | `0.1.2`  | None                                                |
| `v0.2.0`  | `5e6caf8` | `v0.1.2`  | Automated release publication & v0.2 features (#35)                 | `0.2.0`         | `0.2.0`  | None                                                |
| `v0.2.1`  | `585766e` | `v0.2.0`  | Partial updates & CSV round-trip fixes (#39)                        | `0.2.1`         | `0.2.1`  | None                                                |
| `v0.2.2`  | `702699d` | `v0.2.1`  | Security hardening: CSRF, ports, rate limiter (#41)                 | `0.2.2`         | `0.2.2`  | None                                                |
| `v0.2.3`  | `9ed0791` | `v0.2.2`  | Realtime socket hardening (#42)                                     | `0.2.3`         | `0.2.3`  | None                                                |
| `v0.2.4`  | `14aec19` | `v0.2.3`  | CI metadata-only release commit targeting (#48)                     | NO RELEASE      | `0.2.4`  | CI-only change triggered PATCH                      |
| `v0.2.5`  | `081a186` | `v0.2.4`  | Web lazy-loading perf (#44)                                         | `0.2.5`         | `0.2.5`  | None                                                |
| `v0.2.6`  | `9b6c1a9` | `v0.2.5`  | Infra fixes & CI integration tests (#53)                            | `0.2.6`         | `0.2.6`  | None                                                |
| `v0.2.7`  | `5d48807` | `v0.2.6`  | Redact Slidev capability from logs (#56)                            | `0.2.7`         | `0.2.7`  | None                                                |
| `v0.2.8`  | `6f98505` | `v0.2.7`  | UI dialog focus fix (#57)                                           | `0.2.8`         | `0.2.8`  | None                                                |
| `v0.2.9`  | `442e5de` | `v0.2.8`  | Production dependency updates (#59)                                 | `0.2.9`         | `0.2.9`  | None                                                |
| `v0.2.10` | `3ab9c5e` | `v0.2.9`  | Release metadata sync commit                                        | NO RELEASE      | `0.2.10` | Metadata-only commit triggered PATCH                |
| `v0.3.0`  | `055205d` | `v0.2.10` | v0.3.0 release candidate features (#69)                             | `0.3.0`         | `0.3.0`  | None                                                |
| `v0.3.1`  | `f71d4d5` | `v0.3.0`  | Docker image optimization (#74)                                     | `0.3.1`         | `0.3.1`  | None (OCI artifact impact)                          |
| `v0.3.2`  | `3f488ee` | `v0.3.1`  | Testing & CI optimization (#76)                                     | NO RELEASE      | `0.3.2`  | CI-only perf triggered PATCH                        |
| `v0.3.3`  | `cfcf66a` | `v0.3.2`  | Security dependency audit cache (#77)                               | NO RELEASE      | `0.3.3`  | CI-only fix triggered PATCH                         |
| `v0.3.4`  | `dbae586` | `v0.3.3`  | Release gate current commit fix (#78)                               | NO RELEASE      | `0.3.4`  | CI-only fix triggered PATCH                         |
| `v0.3.5`  | `3e1b763` | `v0.3.4`  | Release idempotent payload fix (#79)                                | NO RELEASE      | `0.3.5`  | CI-only fix triggered PATCH                         |
| `v0.3.6`  | `f5050d6` | `v0.3.5`  | Backend Engineering 2.0 Wave 1 (#81)                                | `0.3.6`         | `0.3.6`  | None                                                |
| `v0.3.7`  | `d5b2987` | `v0.3.6`  | Backend Engineering 2.0 Wave 2 (#82)                                | `0.3.7`         | `0.3.7`  | None                                                |
| `v0.3.8`  | `b14c47c` | `v0.3.7`  | Backend Engineering 2.0 Wave 3 (#84)                                | `0.3.8`         | `0.3.8`  | None                                                |
| `v0.4.0`  | `7f1a2c9` | `v0.3.8`  | Backend Engineering 2.0 Wave 4 (#87, includes `feat(storage-jobs)`) | `0.4.0`         | `0.4.0`  | None (`package.json` still at `0.3.8` pending sync) |

## Key Findings

1. **CI-only releases**: `v0.2.4`, `v0.2.10`, and `v0.3.2`–`v0.3.5` were triggered by CI/release-automation commits without runtime product changes.
2. **`v0.3.8 -> v0.4.0` transition**: Correct. PR #87 included `feat(storage-jobs)` (durable jobs, RustFS staging, Studio async UI), justifying a MINOR bump.
3. **Version drift**: Root `package.json`, `apps/api/package.json`, and `apps/web/package.json` remain at `0.3.8` while tag `v0.4.0` is published on `7f1a2c9`.
4. **Maintenance branch `release/0.3.x`**: **Not required**. MeetStack is pre-1.0 (`0.x`), `v0.4.0` is backwards-compatible, and no active LTS deployment requires backports to `0.3.x`.
