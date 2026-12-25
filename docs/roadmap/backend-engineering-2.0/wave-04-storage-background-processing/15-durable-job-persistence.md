# 15 — Durable Job Persistence (Wave 4B)

## Migration 0014

Added idempotent SQL migration `packages/core/drizzle/0014_wave4_durable_background_jobs.sql` (registered in `packages/core/drizzle/meta/_journal.json`) creating:

- `background_jobs`: durable job state machine (`QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCEL_REQUESTED`, `CANCELLED`), workspace/owner isolation, partial unique index on `(workspace_id, owner_id, idempotency_key)`, leasing columns (`lease_owner`, `lease_token`, `lease_expires_at`, `heartbeat_at`), `expires_at` retention index, and `CHECK` constraints for `status`, `progress`, and `attempts`/`max_attempts`.
- `conversion_cache`: persistent conversion artifact cache scoped strictly by `(workspace_id, owner_id, content_hash, format, converter_version, params_hash)` with `expires_at` index and `CHECK` constraints.

## Runtime Wiring (`apps/api/src/index.ts`)

- PostgreSQL installations always instantiate `PostgresBackgroundJobRepository` and `PostgresConversionCacheRepository` and inject them into `buildServer(...)`.
- Silent fallback to `InMemoryBackgroundJobRepository` in `NODE_ENV=production` is explicitly forbidden (fail-closed startup error).
- Non-production dev/test environments without `DATABASE_URL` use explicit, logged `InMemory` fallbacks.

## Leasing, Heartbeat & Fencing

- `claimNext` uses `FOR UPDATE SKIP LOCKED` and issues a unique UUID `lease_token` with `lease_expires_at` (default 30s).
- `BackgroundJobEngine` renews leases periodically via `renewLease(id, leaseToken, leaseDurationMs)` (every 1/3 lease duration). If renewal fails, execution aborts immediately.
- `updateProgress`, `markCompleted`, `markFailedOrRetry`, and `markCancelled` enforce fencing by `lease_token`, preventing stale workers from overwriting or completing recovered jobs.
- `recoverStaleProcessing` only recovers `PROCESSING`/`CANCEL_REQUESTED` jobs whose `lease_expires_at <= now` (or legacy rows without lease), protecting healthy active jobs.
