# 08 — Measurable Acceptance Criteria (Wave 3)

- **Baseline SHA (Frozen Wave 2D):** `1b049c0`
- **Previous Candidate SHAs:** `ae6eb6b` (`NO-GO`), `4b95d5c` (5/6 audits PASS, 1 security finding remediated)
- **Final Candidate Code SHA:** `9e0fcb6`
- **Evidence:** `evidence/wave-03/{runtime-benchmark-playwright.json,api-recovery-online-browser.json,render-measurements.json,security-targeted.txt,e2e-affected.txt,docker-smoke.txt}`

| Criterion                                    | Baseline (`1b049c0`)       | Previous (`ae6eb6b`)    | Target                | Measured (`4b95d5c` / `9e0fcb6`)                                                                         |        Verdict        |
| :------------------------------------------- | :------------------------- | :---------------------- | :-------------------- | :------------------------------------------------------------------------------------------------------- | :-------------------: |
| Out-of-order polling overwrite               | Unserialized `setInterval` | 14/14 migrated          | **0** overwrites      | 14/14 HTTP pollers migrated to `createSerializedPoller` + `AbortSignal`; `createVersionGuard` active     |       **PASS**        |
| Duplicate `/api/auth/me` on initial `/` load | **3×**                     | **4×**                  | **1×**                | **1×** `GET /api/auth/me` (Playwright runtime)                                                           |       **PASS**        |
| Offline bootstrap console errors             | **8** (**3** premature)    | **6** (**0** premature) | **<= 2**              | **2** (`GET /api/auth/me`, `GET /api/auth/bootstrap/status`), **0** premature calls                      |       **PASS**        |
| API recovery (browser stays online)          | Not verified               | Not verified            | Recover cleanly       | `auth/me`, `permissions`, `capabilities`, `settings` recovered with `navigator.onLine === true`          |       **PASS**        |
| Mascot Racer 500ms root re-renders           | 2 Hz full-view             | 0 root intervals        | **0** root re-renders | **0** root `setNowMs` intervals across all 3 views; **6** `<RaceClock />` leaf usages                    |       **PASS**        |
| Broad Context re-renders                     | Unsplit contexts           | Split                   | Segmented             | `AuthSessionContext` / `FeatureCapabilitiesContext` and `UserPreferencesActionsContext`                  |       **PASS**        |
| Targeted security (cache/epoch/isolation)    | —                          | —                       | **100% PASS**         | 4/4 files, **27/27 PASS**; Audit #2 finding remediated in `9e0fcb6`                                      |       **PASS**        |
| Local OCI build & Docker smoke               | —                          | —                       | Build + web up        | Both images built (`meetstack-api`, `meetstack-web`); `WEB_ROOT=200` (`API_HEALTH=000` without Postgres) |      **PARTIAL**      |
| Affected E2E suite                           | —                          | —                       | Run affected specs    | 6 passed, 3 failed / 17 skipped (`wave1` expects external `localhost:3102`)                              |      **PARTIAL**      |
| 6 Independent Read-Only Facade Audits        | —                          | Pending                 | 6/6 clear             | 5/6 PASS on `4b95d5c`; Audit #2 blocking finding (`stale capabilities on 401/403`) fixed in `9e0fcb6`    | **PASS (remediated)** |
