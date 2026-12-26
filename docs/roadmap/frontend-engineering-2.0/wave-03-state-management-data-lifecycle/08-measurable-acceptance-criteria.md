# 08 — Measurable Acceptance Criteria (Wave 3)

| Criterion | Baseline (`1b049c0`) | Target | Verification Method |
| :--- | :--- | :--- | :--- |
| Out-of-order polling overwrite | Unserialized `setInterval` (only 3 `AbortController` sites) | **0** overwrites (100% of targeted polling loops serialized + aborted on unmount) | Unit tests with deferred/reversed promises |
| Duplicate `/api/auth/me` on initial `/` load | 3× `GET /api/auth/me` | **1×** in-flight request (deduplicated) | Playwright network log assertion |
| Unauthenticated bootstrap 401/404 cascade | 8 console errors on `/` offline | **<= 2** expected offline signal (zero unguarded dependent 401s) | Playwright console check against `baseline-metrics.json` |
| Mascot Racer 500ms root re-renders | 2 Hz full-view re-render in 3 views | **0** root re-renders per 500ms tick (isolated clock leaf) | React Profiler / render-count test |
| Broad Context re-renders | Unsplit `UserPreferencesContext` / `CapabilitiesContext` | Measurable reduction on single-key updates | Unit test with render counters |
| Existing quality gates | Green on Wave 2D (`1b049c0`) | `typecheck`, `lint`, `test`, `build`, `validate-web-css`, and affected E2E **100% PASS** | CI-equivalent local commands |
