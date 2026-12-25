# 13 — Independent Read-Only Audit

An independent read-only auditor (`research` subagent) reviewed all Wave 4 changes across `@meetstack/contracts`, `@meetstack/core`, `@meetstack/module-live-presentations`, and `@meetstack/api`.

## Initial Audit Verdict

**NO-GO** (pending remediation of Critical and High blockers).

## Remediated Blockers

| #   | Severity | Finding                                                                                                                | Remediation Applied                                                                                                                                                                            |
| :-- | :------- | :--------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Critical | Unauthenticated `/jobs` Socket.IO namespace & `hostToken` leaked in `job.result` / `job:progress`                      | Added `nsp.use(...)` handshake guard on `/jobs` requiring `ownerId` + `token`; removed `hostToken` and full `deck` from `job.result` (returns only `{ deckId, title, slideCount, cacheHit }`). |
| 2   | Critical | `resolveJobScope` read `request.user` instead of `request.auth`, collapsing cookie-authenticated users by IP           | Updated `resolveJobScope` to read authoritative `request.auth.userId` and `request.auth.workspaceId`; removed spoofable `x-client-id` fallback.                                                |
| 3   | High     | `/api/jobs*` missing from `classifyHttpRoute` (non-admin presenters got 403)                                           | Added `/api/jobs` and `/api/jobs/*` to `classifyHttpRoute` alongside `/api/presentations/import` (`presentations.create`).                                                                     |
| 4   | High     | `ServerOptions` lacked DI for `jobRepository`/`conversionCacheRepository` and `recoverStaleJobs()` not invoked on boot | Added `jobRepository` and `conversionCacheRepository` to `ServerOptions` and invoked `jobEngine.recoverStaleJobs("api_startup")` at server boot.                                               |
| 5   | High     | `idempotencyKey` bypassed `maxActiveJobsPerOwner` quota & deduplicated requests leaked `/tmp` dirs                     | Enforced quota for new keys even when `idempotencyKey` is present; set `handedOffToJob = !deduplicated` so duplicate requests clean up `/tmp` immediately.                                     |
| 6   | Medium   | `terminateChild` checked `!child.killed` before `SIGKILL` (dead code after `SIGTERM`)                                  | Fixed check to `child.exitCode === null && child.signalCode === null`.                                                                                                                         |

## Residual Reservations (Tracked for Wave 4B Follow-up)

- Generate Drizzle SQL migration (`0014_*`) for `background_jobs` and `conversion_cache` and wire `PostgresBackgroundJobRepository` in `apps/api/src/index.ts`.
- Stage uploaded async import source files in S3 instead of local `/tmp` so automatic/manual retries survive restarts and multi-worker deployments.
- Wire `StorageLifecycleManager` as a scheduled `"storage.cleanup"` job targeting `presentations/` and `sessions/` prefixes.

## Post-Remediation Verdict

**GO WITH RESERVATIONS** (all Critical/High security & isolation blockers resolved; remaining durability enhancements scoped cleanly for Wave 4B).
