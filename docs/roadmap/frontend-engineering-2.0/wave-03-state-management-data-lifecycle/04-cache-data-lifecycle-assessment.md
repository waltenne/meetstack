# 04 — Cache & Data Lifecycle Assessment

## Current State

- **No centralized client cache:** Every view performs direct `fetch()` calls with local `useState`/`useEffect`.
- **No request deduplication:** Parallel mounts (e.g., bootstrap of `/`) trigger duplicate requests (observed in `e2e/live-quiz-v21-responsive.spec.ts` logs: multiple `GET /api/auth/me` returning `401` on initial load).
- **Offline / Local-Unavailable UX:** In the offline baseline (`docs/roadmap/frontend-engineering-2.0/evidence/baseline-metrics.json`), loading `/` produces **8 console errors (401/404)** instead of a coordinated, quiet offline/unauthenticated state.
- **No shared retry/backoff policy:** Polling loops retry unconditionally at fixed 1s–2s intervals even on transient network errors or 401/404 responses.

## Recommended Lifecycle Primitives (Minimal Scope)

- Introduce a lightweight, zero-dependency polling/fetch helper (serialized in-flight guard + `AbortController` + backoff on error) in `@meetstack/core` or `@meetstack/ui` (browser-safe, no Node imports).
- Gate dependent authenticated fetches (`/api/auth/me/permissions`, `/api/settings/preferences`, `/api/settings/workspace`) on confirmed session state from `CapabilitiesContext`.
- Standardize offline / local-unavailable banner handling without introducing a heavy third-party state library unless metrics justify it.
