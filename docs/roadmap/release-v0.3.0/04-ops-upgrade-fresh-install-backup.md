# Operational Readiness, Upgrade, Fresh Install, Performance & Backup/Rollback Plan

## 1. Phase 6 — Upgrade Readiness (`v0.2.9` → `v0.3.0`)

- **Status:** **NOT VERIFIED (RELEASE BLOCKER)**
- **Assessment:** Although `normalizePresentationDeck` provides zero-migration read-time backward compatibility for legacy Slidev decks and no new Drizzle SQL migrations were added since `0012`, an end-to-end isolated upgrade drill from a populated `v0.2.9` instance (users, roles, workspaces, settings, PDF/Slidev decks, sessions, quizzes, raffles, word clouds, RustFS objects) with pre-upgrade backup and post-upgrade verification has **not** been executed for the `v0.3.0` candidate.
- **Required Action:** Execute isolated `v0.2.9` → `v0.3.0` upgrade drill in a disposable Docker Compose environment and record evidence before authorizing GO.

## 2. Phase 7 — Fresh Installation

- **Status:** **NOT VERIFIED (RELEASE BLOCKER)**
- **Assessment:** Running Docker stacks (`meetstack-api` on `3002`, `meetstack-r1-api` on `3102`) are healthy (`v0.2.10`), but a clean-room installation following solely the official Quickstart (clone → `.env` → `docker compose up` → migrations → first admin bootstrap → workspace → first deck → live session → audience join) has **not** been executed for `v0.3.0`.

## 3. Phase 8 — Operational Deployment Modes

- **Local (Localhost / Offline):** Supported by design; `meetstack-api` and `meetstack-web` operate without external internet or Cloudflare Tunnel.
- **LAN:** Supported via local IP binding, scannable QR Code, and WebSocket; requires validation on mobile devices in the `v0.3.0` operational drill.
- **Public Access (Cloudflare Quick / Named Tunnel):** Optional (`meetstack-tunnel` healthy on port `2000`); never mandatory for local presentations.

## 4. Phase 9 — Reliability & Performance

- **Status:** **NOT VERIFIED for `v0.3.0` (RELEASE BLOCKER)**
- **Baseline:** Prior soak test (R5) validated **100 concurrent participants** on `v0.2.x` (`meetstack-r5-api` currently runs `0.1.2`).
- **Required Action:** Run synthetic client load tests (25, 50, 100, 200 participants) against the `v0.3.0` candidate recording hardware, latency, memory/CPU, PostgreSQL/Redis/RustFS/Socket.IO metrics, and establish documented operational limits.

## 5. Phase 12 — Backup & Rollback Plan

MeetStack ships coordinated backup/restore tooling (`scripts/backup.ts`, `scripts/backup-verify.ts`, `scripts/restore.ts`, `scripts/restore-test.ts`, Recovery Bundle v2.0.0):

1. **Pre-Upgrade Backup:**
   - Capture PostgreSQL dump, RustFS/S3 persistent objects, 7 JSON stores, and `.env` / Compose configuration via `scripts/backup.ts`.
   - Verify bundle integrity and checksums with `scripts/backup-verify.ts`.
   - Pin current Docker image digests/tags (`v0.2.9`) before pulling/building `v0.3.0`.
2. **Rollback Strategy:**
   - Drizzle migrations are forward-only; **direct schema down-migration is not supported**.
   - To roll back safely: stop `v0.3.0` containers, revert image tags to `v0.2.9`, restore the verified pre-upgrade Recovery Bundle via `scripts/restore.ts`, and restart `v0.2.9`.
   - Always test restore in an isolated environment (`scripts/restore-test.ts`) before production upgrades.
