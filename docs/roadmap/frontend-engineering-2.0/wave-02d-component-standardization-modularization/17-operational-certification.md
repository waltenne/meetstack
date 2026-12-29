# 17 — Operational Certification Report (Wave 2D)

- **Current Certified Code SHA:** `fa84eb6` (exact OCI build from `fa84eb6` — zero unverified `latest` reuse)
- **Built Image IDs (`fa84eb6`):**
  - `w2d-cert-fa84eb6-web:latest` — `sha256:762a6a0927c4290d0c1884392cb31d81d329fbe02cb11f5fc93f48de046c8381` (`63.5MB`, `nginx/1.31.7`, Alpine 3.24.2)
  - `w2d-cert-fa84eb6-api:latest` — `sha256:ea8834f587639abaa81a9091993b5e682bc17ac460994c2270bc2b88883018df` (`1.85GB`, Node 24, Alpine 3.25.1)
- **Verdict:** **PASS** (OCI build, disposable R1 stack, migrations, healthchecks, PG/Redis/RustFS, auth/CSRF, Socket.IO, Trivy 0 HIGH/CRITICAL, local OWASP ZAP 0 FAIL, clean teardown)

## 1. Current Isolated Disposable Stack (`w2d-cert-fa84eb6`)

- **Docker:** Engine `29.4.0`, Compose `v5.1.1` (`linux/amd64`)
- **Project Name:** `w2d-cert-fa84eb6` (completely isolated from pre-existing `meetstack-*` stack)
- **Restrictions Honored:** Local build only; **no images pushed or published**.
- **Security Scans (`fa84eb6`):**
  - **Trivy (`HIGH,CRITICAL`):** `w2d-cert-fa84eb6-web:latest` = **0 vulnerabilities, 0 secrets**; `w2d-cert-fa84eb6-api:latest` = **0 vulnerabilities, 0 secrets**.
  - **OWASP ZAP Baseline (`ghcr.io/zaproxy/zaproxy:stable`):** Executed locally against `http://meetstack-r1-web:8080` on `meetstack-r1-network` (`exit 0`; `FAIL-NEW: 0 | FAIL-INPROG: 0 | WARN-NEW: 10 | INFO: 0 | PASS: 58`).
  - **Gitleaks (Docker):** `29.26 MB` scanned in `8.16s`, **0 leaks**.
  - **Teardown:** `docker compose -p w2d-cert-fa84eb6 ... down -v` removed all 10 resources (`5` containers, `4` volumes, `1` network); pre-existing `meetstack-*` stack verified healthy and untouched.

## 2. Historical Execution Log & Timings (`w2d-cert-c4d5cda`, baseline before formatting/visual-only deltas)

> **Provenance note:** The detailed step timings below were recorded during the initial disposable R1 stack certification on `c4d5cda`. Subsequent deltas (`e4aa712`, `086d7a0`, `fa84eb6`) changed only formatting and frontend UI/layout styling; `w2d-cert-fa84eb6` was rebuilt and re-verified for health, migrations, PG/Redis/RustFS, auth/CSRF, Socket.IO, Trivy, ZAP, and teardown.

| Step                    | Command / Action                                                                                                      | Duration | Exit | Evidence                                                                                                                           |
| :---------------------- | :-------------------------------------------------------------------------------------------------------------------- | :------: | :--: | :--------------------------------------------------------------------------------------------------------------------------------- |
| OCI Build               | `dc build api web`                                                                                                    |   161s   | `0`  | `api` `1.85GB` (`USER nodejs`, `3001`); `web` `63.5MB` (`USER nginx`, `8080`)                                                      |
| Stack Up                | `dc --profile local-db --profile local-redis --profile local-storage up -d --no-build`                                |   12s    | `0`  | All 5 containers `Up (healthy)`, `FailingStreak: 0`                                                                                |
| Migrations              | `docker exec w2d-cert-c4d5cda-api node /app/node_modules/@meetstack/core/dist/db/migrate.js`                          |    1s    | `0`  | 15 Drizzle migrations (`0000..0014`), 41 public tables created                                                                     |
| Healthchecks            | `/health/live`, `/health/ready`, `/health/startup`, Web `/` via nginx                                                 |    —     | `0`  | All `200 OK`; `database`, `redis`, `storage` all `healthy`; SPA `18,806B` + security headers                                       |
| Catalog                 | `GET /api/tools` (direct + via nginx)                                                                                 |    —     | `0`  | `200 OK`, 5 tools (`live-presentations`, `live-raffle`, `mascot-racer`, `live-interactions`, `crm`)                                |
| Services                | PG 16.16, Redis 7.4.12, RustFS 1.0.7                                                                                  |    —     | `0`  | `pg_isready` OK (5 seeded roles), Redis `PONG`, RustFS `/health/ready` `ready:true`, S3 `ListBuckets` OK (`w2d-cert-c4d5cda`)      |
| Auth & Bootstrap        | `status` → wrong token (`403`) → valid bootstrap (`201`) → repeat (`409`) → `/me` (`401`/`200`) → login (`200`/`401`) |    —     | `0`  | CSRF + cookie issued; DB verified (`1` admin, `2` auth_sessions, `1` system_bootstrap)                                             |
| Socket.IO & Integration | `GET /socket.io/?EIO=4&transport=polling` + `POST /api/sessions` (`live-raffle`)                                      |    —     | `0`  | Handshake `200` direct + via nginx; `POST /api/sessions` `201` (`publicCode=S464XP`), persisted in PostgreSQL; unauth `POST` `401` |
| Teardown                | `dc ... down -v`                                                                                                      |   11s    | `0`  | 5 containers, 4 volumes, 1 network removed; pre-existing stack verified healthy and untouched                                      |

## 3. Operational Caveats

1. **Manual Migration on Fresh Volume:** API container does not auto-migrate on boot by design; operators must run `db:migrate` on fresh databases.
