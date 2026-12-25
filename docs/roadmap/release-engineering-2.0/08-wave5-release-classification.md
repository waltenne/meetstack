# Phase 8 — Wave 5 Release Classification (Draft PR #88)

- **PR**: #88 (`perf/backend-observability-certification`, candidate SHA `ce9d6fd53e93709a44e3d37dcbaabd8f71b66ba8`)
- **Current Stable Release**: `v0.4.0` (`7f1a2c9`)
- **Remote Checks**: 20 passed, 0 failed, 3 conditional skips (`extended-security`, `performance`, `CodeQL` neutral).

## Effective Product & Contract Impact

Inspecting the runtime diff (`apps/api/src/server.ts`, `apps/api/src/authorization-middleware.ts`, `packages/core/src/jobs/job-engine.ts`):

1. **New public HTTP endpoints**:
   - `GET /health/live` (liveness probe)
   - `GET /health/startup` (startup probe)
   - `GET /metrics` (Prometheus-compatible metrics endpoint)
2. **Readiness & job recovery enhancements**:
   - Enriched `/health` readiness payload and durable job recovery logic in `job-engine.ts`.
3. **Structured logging & security**:
   - Backwards-compatible authorization middleware refinement and structured observability logging.

## Classification Decision

- **Recommended Next Version**: **`v0.5.0`** (MINOR bump from `v0.4.0`).
- **Justification**: Although the PR title uses `perf(observability):`, the actual diff **expands the public HTTP contract** by introducing new operational endpoints (`/health/live`, `/health/startup`, `/metrics`). Under MeetStack's SemVer 2.0.0 policy (`docs/governance/VERSIONING.md`), expanding public contracts requires a **MINOR** increment (`0.4.0 -> 0.5.0`), not a PATCH (`0.4.1`).
- **Recommendation for PR #88**: Retitle PR #88 (or include a `feat(observability):` commit) before merge so the Release Engine classifies it deterministically as `v0.5.0`. Do **not** alter `v0.4.0` history or place Wave 5 in `v0.3.x`.
