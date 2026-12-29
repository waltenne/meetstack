# 05 — HTTP & Render Baseline (Wave 3)

## Offline HTTP Baseline (`docs/roadmap/frontend-engineering-2.0/evidence/baseline-metrics.json`)

| Route           | Viewport | Requests | Console Errors | Load (ms) | JS Heap Used (MB) |
| :-------------- | :------- | -------: | -------------: | --------: | ----------------: |
| `/` (light)     | 1440×900 |       15 |    8 (401/404) |     1,666 |             10.68 |
| `/` (dark)      | 1440×900 |       15 |    8 (401/404) |     1,590 |             10.68 |
| `/` (mobile)    | 390×844  |       15 |    8 (401/404) |     1,489 |             10.68 |
| `/docs`         | 1440×900 |       22 |    6 (401/404) |     1,660 |             11.35 |
| `/settings`     | 1440×900 |       28 |    7 (401/404) |     1,563 |             12.11 |
| `/word-cloud`   | 1440×900 |       37 |    8 (401/404) |     1,717 |             12.11 |
| `/raffle`       | 1440×900 |       15 |    8 (401/404) |     1,550 |             10.68 |
| `/mascot-racer` | 1440×900 |       15 |    8 (401/404) |     1,692 |             10.68 |

## Authenticated Unauthenticated-Redirect Observation (`939f8b2` E2E logs)

- Opening `/tools/live-interactions?tool=quiz` before login immediately fires:
  - `GET /api/auth/me` (called **3×** returning `401`)
  - `GET /api/auth/me/permissions` (`401`)
  - `GET /api/settings/preferences` (`401`)
  - `GET /api/settings/workspace` (`401`)
  - `GET /api/auth/bootstrap/status` (`200`)
  - `GET /api/me/capabilities` (`200`)

## Render Hotspots

- **Mascot Racer 500ms clocks:** 2 full view re-renders/sec at root of `MascotRacerShell`, `MascotRacerStageView`, and `MascotRacerParticipantView`.
- **Context fan-out:** `UserPreferencesContext` (647 LOC) and `CapabilitiesContext` (256 LOC) re-render consumers when unrelated keys change.
