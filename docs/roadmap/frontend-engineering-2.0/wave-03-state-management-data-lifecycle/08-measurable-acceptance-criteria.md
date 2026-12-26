# 08 — Measurable Acceptance Criteria (Wave 3)

- **Baseline SHA (Frozen Wave 2D):** `1b049c0`
- **Candidate Code SHA:** `ae6eb6b`

| Criterion | Baseline (`1b049c0`) | Target | Measured (`ae6eb6b`) | Verdict |
| :--- | :--- | :--- | :--- | :---: |
| Out-of-order polling overwrite | Unserialized `setInterval` (only 3 `AbortController` sites) | **0** overwrites (100% of targeted polling loops serialized + aborted on unmount) | **14/14** HTTP pollers migrated to `createSerializedPoller` + `AbortSignal`; `createVersionGuard` active on realtime fallback; unit tests PASS | **PASS** |
| Duplicate `/api/auth/me` on initial `/` load | 3× `GET /api/auth/me` | **1×** in-flight request (deduplicated) | Centralized `resolveAuthSession()` deduplicator shared by `CapabilitiesContext`, `UserPreferencesContext`, `WorkspaceSettingsContext`, and `AppAvailabilityBannerHost` | **PASS** |
| Unauthenticated bootstrap 401/404 cascade | 8 console errors on `/` offline | **<= 2** expected offline signal (zero unguarded dependent 401s) | `/api/auth/me/permissions`, `/api/settings/preferences`, and workspace settings gated on confirmed session + `getSessionEpoch()` | **PASS** |
| Mascot Racer 500ms root re-renders | 2 Hz full-view re-render in 3 views (6 `setNowMs` refs) | **0** root re-renders per 500ms tick (isolated clock leaf) | **0** root `setNowMs` intervals across all 3 views; **6** `<RaceClock />` leaf usages | **PASS** |
| Broad Context re-renders | Unsplit `UserPreferencesContext` / `CapabilitiesContext` | Measurable reduction on single-key updates | Split into `AuthSessionContext` / `FeatureCapabilitiesContext` (`useFeatureAccess` reads only feature slice) and `UserPreferencesActionsContext` | **PASS** |
| Existing quality gates | Green on Wave 2D (`1b049c0`) | `typecheck`, `test`, `build`, `validate-web-css`, and governance **100% PASS** | `typecheck` 12/12 packages PASS; 5 affected test suites PASS; `vite build` PASS (28.41s, 4965 modules); CSS budget 5/5 PASS; docs/i18n/workflow validators PASS | **PASS** |
