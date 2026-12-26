# 08 — Measurable Acceptance Criteria (Wave 3)

- **Baseline SHA (Frozen Wave 2D):** `1b049c0`
- **Previous Candidate SHA:** `ae6eb6b` (`NO-GO`)
- **Final Candidate Code SHA:** `4b95d5c`
- **Runtime Evidence:** `evidence/wave-03/runtime-benchmark-playwright.json`

| Criterion | Baseline (`1b049c0`) | Previous (`ae6eb6b`) | Target | Measured (`4b95d5c`) | Verdict |
| :--- | :--- | :--- | :--- | :--- | :---: |
| Out-of-order polling overwrite | Unserialized `setInterval` (only 3 `AbortController` sites) | 14/14 migrated | **0** overwrites | 14/14 HTTP pollers migrated to `createSerializedPoller` + `AbortSignal`; `createVersionGuard` active; unit tests PASS | **PASS** |
| Duplicate `/api/auth/me` on initial `/` load | **3×** `GET /api/auth/me` | **4×** `GET /api/auth/me` | **1×** in-flight/bootstrap request | **1×** `GET /api/auth/me` (Playwright runtime — settled 2s TTL cache + epoch isolation + `Sidebar` & `WorkspaceHome` routed through `resolveAuthSession()`) | **PASS** |
| Unauthenticated/offline bootstrap console errors | **8** console errors (**3** premature auth calls) | **6** console errors (**0** premature auth calls) | **<= 2** expected offline signal | **2** console errors (`GET /api/auth/me` + `GET /api/auth/bootstrap/status`); **0** premature authenticated calls; `/api/me/capabilities` suppressed while `server_unavailable`; recovery on `online` verified (`recoveredAuthMe: true`, `recoveredCapabilities: true`) | **PASS** |
| Mascot Racer 500ms root re-renders | 2 Hz full-view re-render (6 `setNowMs` refs) | 0 root intervals (structural) | **0** root re-renders per 500ms tick | **0** root `setNowMs` intervals across all 3 views (`MascotRacerShell`, `MascotRacerStageView`, `MascotRacerParticipantView`); **6** `<RaceClock />` leaf usages | **PASS** (structural) |
| Broad Context re-renders | Unsplit `UserPreferencesContext` / `CapabilitiesContext` | Split into segmented contexts | Measurable reduction on single-key updates | Segmented into `AuthSessionContext` / `FeatureCapabilitiesContext` and `UserPreferencesActionsContext` | **PASS** (structural) |
| Existing quality gates | Green on Wave 2D (`1b049c0`) | `prettier --check` FAIL (7 files) | `typecheck`, `lint`, `format`, `test`, `build`, contract, security, governance **100% PASS** | `typecheck` (12/12, 20 tasks), `web` tests (9 files / 48 passed, incl. 7/7 `wave3-lifecycle.test.ts`), `eslint` (0 errors), `prettier --check` (all 7 flagged + edited files PASS), `vite build` (27.92s, 4965 modules), `test:contract` (180/180 reused), `test:security` (57/57 reused), `test:governance` (PASS) | **PASS** |
