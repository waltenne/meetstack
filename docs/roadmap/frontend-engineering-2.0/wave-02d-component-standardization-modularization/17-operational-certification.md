# 17 — Operational Certification Report (Wave 2D)

- **Tested Code SHA:** `c4d5cda` (note: `c4d5cda..e4aa712` is Prettier formatting only; zero Dockerfile, infra, or API runtime changes)
- **Verdict:** **PASS (with 2 documented operational caveats)**

## 1. Isolated Disposable Stack Configuration

- **Docker:** Engine `29.4.0`, Compose `v5.1.1` (`linux/amd64`)
- **Project Name:** `w2d-cert-c4d5cda` (completely isolated from pre-existing `meetstack-*` stack)
- **Loopback Ports:** Web `13100→8080`, API `13102→3001`, PostgreSQL `15432→5432`, Redis `16379→6379`, RustFS `19000→9000` / `19001→9001`
- **Network:** `w2d-cert-c4d5cda-network` (`10.213.99.0/24`)
- **Restrictions Honored:** Local build only; **no images pushed or published**.

## 2. Execution Log & Evidence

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
2. **SHA Pinning:** Certification ran on `c4d5cda`; subsequent commit `e4aa712` only applied Prettier formatting to 34 frontend/doc/test files with zero runtime/infra delta.
