# 05 — Job Lifecycle & Reliability

## State Machine

- `QUEUED` → `PROCESSING` → `COMPLETED`
- `QUEUED` → `CANCELLED` (immediate cancellation before claim)
- `PROCESSING` → `CANCEL_REQUESTED` → `CANCELLED` (cooperative cancellation via `AbortController`)
- `PROCESSING` → `QUEUED` (retryable error with exponential backoff + jitter when `attempts < maxAttempts`)
- `PROCESSING` → `FAILED` (non-retryable error or `attempts >= maxAttempts`)
- `FAILED` / `CANCELLED` → `QUEUED` (manual retry via `POST /api/jobs/:id/retry`)

## Reliability Controls (`packages/core/src/jobs/job-engine.ts`)

- **Idempotency**: Unique index `(workspace_id, owner_id, idempotency_key)` prevents duplicate job creation.
- **Per-Type & Global Concurrency**: Default `globalConcurrency = 4`, `pptx = 1`, `pdf = 2`, `slidev = 2`, `storage.cleanup = 1`.
- **Per-Owner Quota**: `maxActiveJobsPerOwner = 5` (returns HTTP 429 via `JobQuotaExceededError`).
- **Backoff & Retry**: Exponential backoff (`baseBackoffMs * 2^(attempts-1) + jitter`, capped at `maxBackoffMs`).
- **Graceful Shutdown**: `server.ts` `onClose` calls `jobEngine.stop()` and `documentConverter.shutdown()`.
- **Crash Recovery**: `recoverStaleProcessing()` re-queues interrupted jobs with `recoveryInfo` metadata.
- **Execution Semantics**: At-least-once with idempotency keys (no false exactly-once claims).
