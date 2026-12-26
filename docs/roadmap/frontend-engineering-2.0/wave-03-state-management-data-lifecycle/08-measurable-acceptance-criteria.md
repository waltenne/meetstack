# 08 — Measurable Acceptance Criteria (Wave 3)

- **Baseline SHA (Frozen Wave 2D):** `1b049c0`
- **Candidate Code SHA:** `ae6eb6b`
- **Runtime Evidence:** `evidence/wave-03/runtime-benchmark-playwright.json`

| Criterion | Baseline (`1b049c0`) | Target | Measured (`ae6eb6b`) | Verdict |
| :--- | :--- | :--- | :--- | :---: |
| Out-of-order polling overwrite | Unserialized `setInterval` (only 3 `AbortController` sites) | **0** overwrites | 14/14 HTTP pollers migrated to `createSerializedPoller` + `AbortSignal`; `createVersionGuard` active; unit tests PASS | **PASS** |
| Duplicate `/api/auth/me` on initial `/` load | **3×** `GET /api/auth/me` (Playwright) | **1×** in-flight/bootstrap request | **4×** `GET /api/auth/me` (Playwright runtime — `CapabilitiesContext` calls `force: true` and deduplicator only coalesces in-flight calls) | **FAIL (Blocker)** |
| Unauthenticated bootstrap 401/404 cascade | **8** console errors (Playwright) | **<= 2** expected offline signal | **6** console errors (`4× /api/auth/me` + `/api/auth/bootstrap/status` + `/api/me/capabilities`); **0** premature authenticated calls (down from **3**) | **FAIL (Blocker)** |
| Mascot Racer 500ms root re-renders | 2 Hz full-view re-render (6 `setNowMs` refs) | **0** root re-renders per 500ms tick | **0** root `setNowMs` intervals across all 3 views; **6** `<RaceClock />` leaf usages | **PASS** (structural) |
| Broad Context re-renders | Unsplit `UserPreferencesContext` / `CapabilitiesContext` | Measurable reduction on single-key updates | Segmented into `AuthSessionContext` / `FeatureCapabilitiesContext` and `UserPreferencesActionsContext` | **PASS** (structural) |
| Existing quality gates | Green on Wave 2D (`1b049c0`) | `typecheck`, `lint`, `format`, `test`, `build`, `validate-web-css`, contract, security, governance **100% PASS** | `typecheck`, `test`, `build`, `validate-web-css`, `eslint` (0 errors), `test:contract` (180/180), `test:security` (57/57), `test:governance` **PASS**; `prettier --check` **FAIL (7 files)** | **PARTIAL** |
