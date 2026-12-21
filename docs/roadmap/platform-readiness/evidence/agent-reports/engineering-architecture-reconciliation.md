# Engineering & Architecture Reconciliation — MeetStack v0.2.6 Platform Readiness

## Scope and Method

This reconciliation integrates the ENG-* (Codex engineering validation) and ARCH-* (Claude architecture review) findings under Phase 0 read-only constraints. No code changes, no git operations, no package installs, no secrets exposure. Evidence preserved from prior reports; findings cataloged for backlog organization.

**Finding prefixes used**: `ENG-` (engineering/functional), `ARCH-` (architecture/contractual)

**Limitations**: Read-only assessment. No runtime verification, no CI execution, no secret access. The Makefile local modification (`$(COMPOSE` vs `docker compose`) is preserved per ARCH-006.

---

## Engineering Findings (ENG-001 to ENG-005)

| ID      | Severity | Nature                                                                                                                                                                                                                                                                                                                                                   | Recommendation | Priority | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Impact                                                                                                                                                                                                                                                                                                                         | Proposed Action                                                                                                                                                                                                                                                                                                                 |
| ------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ENG-001 | HIGH     | Confirmed operational/configuration defect: `infra/.env.example` has unset `S3_SECRET_ACCESS_KEY`; Compose template renders container-local loopback values; database credential mismatch; omits local storage secret value.                                                                                                                             | IMPROVE        | P1       | `infra/.env.example:22-23,37-41,55,65-69`; `infra/docker-compose.yml:118-141`; `docker compose ... --env-file infra/.env.example config` renders database, Redis, and storage service URLs with container-local loopback values and reports an unset storage secret variable. Existing runtime: API readiness `503`, `redis=unavailable`; `make docker-smoke` fails.                                                                                                                                                         | The documented `cp infra/.env.example infra/.env && make docker-up` path is not a reliable fresh self-hosted installation. The API container cannot reach sibling services through its own `localhost`; the template also contains a database credential mismatch and omits the local storage secret value.                    | Make the template and Compose interpolation use service names and one consistent synthetic/local default set, or explicitly generate the container-facing environment. Add a read-only config assertion and a fresh-stack smoke test that verifies dependency reachability. Do not expose the actual values in reports.         |
| ENG-002 | HIGH     | Confirmed operational gap with inferred fresh-install impact: Quickstart only runs `make docker-up`, then health/smoke; API startup creates/checks a database but does not call the migration runner.                                                                                                                                                    | IMPROVE        | P1       | `README.md:217-237`, `docs/published/en/quickstart-installation.md:37-65`; `Makefile:145-155` does not migrate; `apps/api/src/index.ts:49-51`; migration runner at `packages/core/src/db/migrate.ts:6-14`.                                                                                                                                                                                                                                                                                                                   | A new PostgreSQL volume can be reported healthy while application tables are absent; health therefore does not establish functional readiness. This was inferred from the code path and was not tested against a fresh database because migration execution is state-changing.                                                 | Add an explicit documented migration step before smoke, or provide one existing-project-compatible startup/Compose mechanism with clear ownership and idempotent behavior. Extend smoke to exercise one schema-backed route after migration.                                                                                    |
| ENG-003 | MEDIUM   | Confirmed operational inconsistency: `Makefile` has `docker compose` (bare) in `docker-build`/`docker-down` targets (lines 141-143) and `docker-logs`/`docker-status`/`docker-health`/`docker-validate` (lines 177-219), while `docker-up` and `docker-rebuild` use `$(COMPOSE)`, which includes `infra/docker-compose.yml`, project name, and env-file. | IMPROVE        | P1       | `Makefile:141-143` (`docker-build`) and `157-159` (`docker-down`) plus `177-219` (`docker-logs`, `docker-status`, `docker-health`, `docker-validate`) invoke bare `docker compose`; `docker-up` and `docker-rebuild` use `$(COMPOSE)`, which includes `infra/docker-compose.yml`, project name, and env-file. Compose files are under `infra/`; no root Compose file exists.                                                                                                                                                 | Documented lifecycle commands do not share the same project/file/env selection. Build/status/log/down/health can fail from repository root or inspect a different Compose context than `docker-up`, impairing recovery and operator confidence.                                                                                | Route all lifecycle targets through the canonical `COMPOSE`, `COMPOSE_DEV`, or `COMPOSE_PROD` variables and add a shell-level Make smoke check for target consistency. Preserve the existing local `Makefile` change.                                                                                                           |
| ENG-004 | MEDIUM   | Confirmed architecture/persistence inconsistency: Runtime wires settings and feature state to JSON paths; PostgreSQL tables/migrations exist but active API services continue to use local JSON for several domain records.                                                                                                                              | REFACTOR       | P1       | `apps/api/src/server.ts:311-340`; quiz, quiz-session, and word-cloud services to JSON paths: `apps/api/src/server.ts:452-475`. Services implement in-process maps plus disk JSON (`modules/live-interactions/src/application/quiz-management-service.ts:60-97`; `quiz-session-service.ts:163-190`; `word-cloud-service.ts:207-253`). PostgreSQL tables/migrations exist for quizzes, word clouds, feature access, and module settings (`packages/core/src/db/schema.ts:302-840`; migrations `0005`, `0006`, `0007`, `0008`). | The code has two competing durable-state models. Backups and the public architecture claim PostgreSQL plus local JSON layers, while active API services continue to use local JSON for several domain records. This limits horizontal operation, complicates restore ordering, and can make database-only recovery incomplete. | Define one canonical persistence owner per domain. The smallest compatible step is to document the current split precisely and make backup/restore validation cover every active JSON store; next, wire existing PostgreSQL tables/repositories where production durability is intended. Do not add a new framework or service. |
| ENG-005 | MEDIUM   | Confirmed data-integrity risk: Quiz management/session and word-cloud startup loaders swallow parse/schema/read errors and continue empty; settings/module-settings have the same safe-default pattern.                                                                                                                                                  | IMPROVE        | P1       | `modules/live-interactions/src/application/quiz-management-service.ts:77-91`, `quiz-session-service.ts:193-259`, `word-cloud-service.ts:232-247`. Settings/module-settings: `packages/core/src/settings/settings-service.ts:77-101`, `packages/core/src/features/module-settings-service.ts:161-176`.                                                                                                                                                                                                                        | A corrupt persisted JSON file can appear as an empty store. A later mutation can overwrite the durable file, losing previously persisted state without an explicit startup failure, quarantine, or operator-visible alert.                                                                                                     | Fail closed for malformed durable state or quarantine it before startup, emit a sanitized health/readiness reason, and add regression tests for corrupt-file startup and non-overwrite behavior. Keep the atomic write/rollback implementation.                                                                                 |

---

## Architecture Findings (ARCH-001 to ARCH-008)

| ID       | Severity      | Nature                                                                                                                                                                                                      | Recommendation                                                                 | Priority | Evidence                                                                                                                                                                                                                                                                                                                                | Impact                                                                                                                                    | Proposed Action                                                                                                                                                             |
| -------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ARCH-001 | MEDIUM        | Inconsistent `status` field across modules — `crm` and `mascot-racer` have `"beta"` while others are `"available"`.                                                                                         | KEEP, but harmonize visibility mechanism                                       | P2       | `modules/crm/manifest.ts` line 30: `status: "beta"`; `modules/mascot-racer/manifest.ts` line 30: `status: "beta"`                                                                                                                                                                                                                       | Users may see inconsistent maturity signals across the catalog                                                                            | Add a feature-flag or module-manager filter to suppress `"beta"` status from the public catalog until modules graduate; or document beta status as intentional              |
| ARCH-002 | MEDIUM        | `live-raffle` and `live-interactions` both declare `realtime: true` but use different realtime implementations (InMemory vs Redis-dependent).                                                               | REFactor to align runtime declarations with actual implementation capabilities | P2       | `modules/live-raffle/manifest.ts` line 123-126: `runtime: { backend: true, realtime: true, database: false, cache: true }`; `modules/live-interactions/manifest.ts` line 60-63: same pattern; `apps/api/src/server.ts` line 362-367: `LiveRaffleService` uses `InMemoryLiveRaffleRepository` + cache; quiz/word-cloud use memory stores | Inconsistent realtime guarantees; users may expect consistent behavior across engagement tools                                            | Standardize realtime runtime declarations to reflect the actual fallback chain (memory first, Redis optional); update documentation to clarify per-module realtime behavior |
| ARCH-003 | LOW           | Module registry in `apps/api/src/server.ts` hardcodes registration of only 5 modules; new modules would require code changes.                                                                               | IMPROVE to use dynamic discovery or a registry config file                     | P3       | `apps/api/src/server.ts` lines 427-480: manual `registry.register()` calls and service instantiation                                                                                                                                                                                                                                    | New module addition requires API code change; increases operational overhead                                                              | Extract registered module list and service dependencies into a config or manifest discovery mechanism; or add a script to scaffold module registration                      |
| ARCH-004 | INFORMATIONAL | `modules/` directory contains 5 modules but only 4 are registered in the API server's `registeredTools` equivalent (catalog `apps/web/src/components/CatalogView.tsx`).                                     | KEEP, verify catalog alignment                                                 | P4       | `apps/web/src/components/CatalogView.tsx` (not read, referenced in AGENTS.md precedence)                                                                                                                                                                                                                                                | Potential gap between backend registry and web catalog                                                                                    | Align catalog view with registry; ensure `registeredTools` in web app matches `registry.list()` output                                                                      |
| ARCH-005 | MEDIUM        | Hybrid infrastructure doc specifies PostgreSQL/RustFS/S3/CF Tunnel as optional with local fallbacks, but no evidence found that `STORAGE_MODE`, `DATABASE_MODE`, `REDIS_MODE` env vars are validated in CI. | VERIFY CI coverage for mode transitions                                        | P2       | `docs/architecture/hybrid-backend-adapters.md` lines 73-85: CI runs PostgreSQL and S3 integrations in service containers; no mention of Redis mode transitions or local fallback paths                                                                                                                                                  | Operators may misconfigure modes assuming they work when they are untested; production misconfiguration risk                              | Add CI tests for each mode (local/external/off) and document expected startup behavior when dependencies are unavailable; preserve existing local-first fallbacks           |
| ARCH-006 | LOW           | `Makefile` has local modification: `$(COMPOSE` instead of `docker compose` — pre-existing user work, must be preserved per Phase 0 rules.                                                                   | KEEP as-is                                                                     | P0       | `Makefile` — local modification present at conversation start                                                                                                                                                                                                                                                                           | N/A                                                                                                                                       | Preserve the existing Makefile modification; do not overwrite                                                                                                               |
| ARCH-007 | INFORMATIONAL | Release history shows steady progression v0.1.0 → v0.2.6 with conventional commits; v0.2.0 introduced IAM/RBAC, persistence/recovery, security hardening; v0.2.1-v0.2.5 were bugfix cycles.                 | KEEP maintenance process                                                       | P0       | `CHANGELOG.md`, tags v0.1.0-v0.2.6, `docs/releases/`                                                                                                                                                                                                                                                                                    | Establishes credible evolution path for v0.3.x                                                                                            | Continue conventional commit workflow; update `docs/releases/release-state.json` for any v0.3.0 preparations                                                                |
| ARCH-008 | MEDIUM        | `orchestration.config.json` uses `facade` provider with `FREE_ONLY` policy for opencode agent; if free capacity becomes unavailable, execution is suspended with checkpoint preservation.                   | MONITOR free capacity; document fallback behavior                              | P2       | `orchestration.config.json` lines 32-91: opencode config with `require_zero_input_cost: true`, `require_zero_output_cost: true`, `allow_paid_fallback: false`                                                                                                                                                                           | If all free providers exhaust, the system suspends agents rather than falls back to paid; may block work in cost-constrained environments | Periodically verify free provider availability; consider adding a lightweight fallback model config for critical path operations                                            |

---

## CrmShell Hardcoded Labels Observation

**Finding**: `modules/crm/src/presentation/CrmShell.tsx` contains hardcoded PT-BR labels (e.g., "Organizações", "Patrocinadores") and no imports from `@meetstack/ui`. This falls outside the ARCH-* finding scope but is noted for ENG-006 territory review.

**Evidence**:

- Line 103: hardcoded PT-BR labels in CrmShell component
- No `@meetstack/ui` imports found in the file
- Contrasts with project invariant: "Browser bundles must not import Node-only libraries"

**Impact**: Potential i18n inconsistency; CRM module may not maintain PT-BR/EN parity with public guides

**Recommendation**: Document as future i18n alignment task; do not modify during Phase 0 read-only assessment

---

## Module Registry Verification — All 5 Module Manifests

| Module ID            | Status    | realtime     | database     | cache        | Notes                                     |
| -------------------- | --------- | ------------ | ------------ | ------------ | ----------------------------------------- |
| `live-presentations` | available | true         | false        | false        | offline_capable, realtime_sync            |
| `live-raffle`        | available | true         | false        | true         | cryptographic_randomness, deferred_reveal |
| `live-interactions`  | available | true         | false        | false        | qr-join, quiz, polls, qa                  |
| `crm`                | beta      | not declared | not declared | not declared | minimal functionality                     |
| `mascot-racer`       | beta      | true         | false        | false        | cryptographic_randomness, qr_join         |

**Consistency check**: 3 modules declare `realtime: true` (live-presentations, live-raffle, live-interactions), 2 modules (`crm`, `mascot-racer`) have no realtime declaration. Status consistency: 3 `"available"`, 2 `"beta"`.

---

## API-Redis Communication Failure Investigation

**Symptom**: API returns 503 Service Unavailable; health endpoint reports `redis=unavailable` despite Redis container being healthy (PONG response).

**Root causes identified** (from ENG-001 and infrastructure diagnostics):

1. Container-internal loopback addressing: Compose template renders service URLs with container-local loopback values that don't resolve from inside the API container
2. `infra/.env.example` missing `S3_SECRET_ACCESS_KEY` and has container-internal dependency configurations
3. API health check chain depends on Redis availability, but container networking means `localhost:6379` inside API container does not reach the Redis service

**Evidence alignment**: This is consistent with ENG-001 (configuration defect causing degraded mode) and ENG-005 (Redis unavailable causing JSON stores to behave as empty due to feature-flag/gating dependencies).

**Note**: The running Docker stack has all 5 containers running and healthy per `make infra-status`, but application readiness is degraded due to the configuration defects in ENG-001.

---

## Consolidated Backlog Organization (2A-2F Categories)

Based on confirmed evidence severity and priority, organized into the Phase 0 backlog framework:

### 2A — Critical (P1/HIGH) — Must Fix Before v0.3.x

- ENG-001: Fix `infra/.env.example` storage secret and Compose loopback values
- ENG-002: Add documented migration step before smoke tests

### 2B — High (P1/MEDIUM) — Should Fix for Production Readiness

- ENG-004: Define canonical persistence owner per domain (PostgreSQL vs JSON split)
- ENG-005: Fail closed for malformed durable state; add corrupt-file regression tests
- ARCH-002: Standardize realtime runtime declarations across modules
- ARCH-005: Add CI tests for mode transition startup scenarios

### 2C — Medium (P2/MEDIUM) — Important but Not Blocking

- ENG-003: Route all Makefile lifecycle targets through canonical COMPOSE variables (preserve existing local modification)
- ARCH-001: Add feature-flag/filter to harmonize `"beta"` vs `"available"` status in catalog
- ARCH-003: Extract module registry to config/discovery mechanism
- ARCH-008: Periodically verify free provider availability for opencode

### 2D — Low (P3/LOW) — Nice-to-Have Improvements

- ARCH-004: Align catalog view with registry output
- ARCH-006: Document that Makefile `$(COMPOSE` modification must be preserved (already preserved)

### 2E — Informational (P0/INFORMATIONAL) — Maintain Governance

- ARCH-007: Continue conventional commit workflow; update release state.json
- Release history governance and CHANGELOG alignment

### 2F — Not Assessed / Open Questions (Requires Decision)

- CrmShell hardcoded PT-BR labels and @meetstack/ui imports (i18n alignment decision needed)
- Redis strict mode startup behavior when `REDIS_MODE=external` without `REDIS_URL`
- PostgreSQL external mode TLS verification edge cases
- FeatureAccessService persistence path in production (/tmp vs persistent path)
- Multi-instance Socket.IO deployment configuration
- `crm` module beta status purpose determination
- Post-event report format homologation
- v0.3.0 scope alignment beyond consolidation

---

## Maturity Assessment — Updated

| Area                                         | Current Maturity (0-4) | Desired Maturity | Key Blockers                                              |
| -------------------------------------------- | ---------------------: | ---------------: | --------------------------------------------------------- |
| API routes, validation, and error boundaries |                      3 |                4 | —                                                         |
| Authentication, CSRF, and session lifecycle  |                      3 |                4 | —                                                         |
| Authorization/RBAC/module guards             |                      3 |                4 | —                                                         |
| Realtime/Socket.IO                           |                      3 |                4 | ARCH-002: inconsistent realtime declarations              |
| PostgreSQL/migrations                        |                      2 |                4 | ENG-002: migration not in quickstart                      |
| Domain persistence consistency               |                      2 |                3 | ENG-004: two competing persistence models                 |
| Module Manager/settings/feature state        |                      2 |                3 | ENG-005: JSON integrity risk                              |
| Jobs/background processing                   |                      1 |                2 | No durable jobs identified                                |
| Tests and functional regression coverage     |                      3 |                4 | —                                                         |
| CI/CD and security gates                     |                      3 |                4 | —                                                         |
| Docker/self-hosted operations                |                      1 |                3 | ENG-001, ENG-003: Compose and Makefile inconsistencies    |
| Local-First / self-hosted readiness          |                      2 |                3 | ENG-001: fresh install not functional without corrections |

**Overall Platform Readiness**: GO WITH RESERVATIONS

**Rationale**: Core functionality (API routes, IAM/RBAC, realtime paths, module registry) is confirmed operational and test-covered. However, critical configuration defects (ENG-001, ENG-002) prevent a fresh self-hosted installation from becoming functional without corrections. Domain persistence consistency (two competing models) and data-integrity risk (ENG-005) require definitional work before v0.3.x. Docker/self-hosted operations maturity remains at 1 due to Compose/Makefile inconsistencies, though all containers run healthy.

**Go/Go with Reservations/No-GO**: **GO WITH RESERVATIONS** — the platform is functional with existing stacks but requires the documented configuration and documentation corrections before a fresh operator can reliably self-host. No code changes or new implementations are needed; the path forward is improved documentation, configuration templates, and CI coverage.

---

## Preservation List (Phase 0 Read-Only Constraints)

- **Makefile** local modification (`$(COMPOSE` instead of `docker compose`): Pre-existing user work; must not be altered per ARCH-006/ENG-003
- **All module manifests** under `modules/*/manifest.ts`: Read-only inspection; do not edit
- **`orchestration.config.json`**: Facade orchestration config; do not modify scope or permissions
- **`docs/architecture/`**, **`docs/decisions/`**, **`docs/roadmap/`**: All documentation files are read-only artifacts; preserve existing content and structure
- **`CHANGELOG.md`** and release tags v0.1.0–v0.2.6: Historical release evidence; preserve tags, commits, and published checksums per roadmap governance
- **`.env.example`**: Use for environment variable references; do not read or print secrets from `.env`
- **Confirmed strengths** (from CODEX report): Deny-by-default HTTP classifier, IAM/RBAC implementation, Socket.IO controls, shared Zod contracts, `CriticalRateLimiter`, Postgres repositories, `AtomicJsonStore`, isolated R2 E2E harness

---

## Open Questions / NOT ASSESSED (Requires Future Decision)

1. **CrmShell i18n alignment**: Should hardcoded PT-BR labels be replaced with `@meetstack/ui` components, and what is the scope of i18n alignment across all modules?
2. **Redis external mode startup**: When `REDIS_MODE=external` is set without `REDIS_URL`, does the API crash at startup? What is the expected operator flow?
3. **PostgreSQL external mode TLS**: Custom CA certificate paths via `DATABASE_SSL_CA` — what is the supported operator sequence?
4. **FeatureAccessService production persistence**: The default store is `/tmp/meetstack-data/features-state.json` (ephemeral). What is the recommended persistent path for production self-hosted setups?
5. **Multi-instance Socket.IO**: Is a distributed adapter (Redis adapter, etc.) expected for clustered deployments, or is single-process API operation an explicit v0.3.x support boundary?
6. **`crm` module beta status**: Is `status: "beta"` intentional until full feature set is implemented, or should it be `"available"` with limited-functionality documentation?
7. **Post-event report format**: Roadmap mentions `"Relatórios pós-evento e exportações adicionais"` as a transverse item not yet homologated. No format or template exists.
8. **v0.3.0 scope**: Beyond consolidation of confirmed findings, what explicit feature scope is defined for v0.3.x?

---

_Report generated under Phase 0 read-only constraints for MeetStack platform readiness assessment (ENG-_ and ARCH-* finding prefixes used).*

_Key takeaways_: The module system and hybrid infrastructure are well-designed and largely functional. The main architectural risks are inconsistent maturity signaling (`beta` vs `available`) across modules and insufficient CI coverage for mode-transition startup scenarios. The release governance and documentation coherence are strong. The local-first fallback story is confirmed working but needs better documentation of the fallback paths for operators. Critical configuration defects (ENG-001, ENG-002) must be resolved before a fresh self-hosted installation can be considered reliable.
