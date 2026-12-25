# 12 — Resilience & Regression Matrix

## Failure Scenarios Verified

| Scenario                             | Mechanism                                                                                      | Verification                                   |
| :----------------------------------- | :--------------------------------------------------------------------------------------------- | :--------------------------------------------- |
| Aborted upload / download            | `AbortController` bound to `request.raw.once("close")` → `Upload.abort()` / `stream.destroy()` | Unit & route hardening                         |
| Duplicate job submission             | `idempotencyKey` unique per `(workspaceId, ownerId, idempotencyKey)`                           | `packages/core/test/background-jobs.test.ts`   |
| Owner job flood                      | `maxActiveJobsPerOwner` → `JobQuotaExceededError` (429)                                        | `packages/core/test/background-jobs.test.ts`   |
| Transient storage / converter error  | Exponential backoff + jitter retry (`attempts < maxAttempts`)                                  | `packages/core/test/background-jobs.test.ts`   |
| Worker / API restart mid-job         | `recoverStaleProcessing()` re-queues interrupted jobs with `recoveryInfo`                      | `packages/core/test/background-jobs.test.ts`   |
| Cooperative cancellation             | `CANCEL_REQUESTED` → `AbortSignal` → `SIGTERM`/`SIGKILL` subprocess → `CANCELLED`              | `packages/core/test/background-jobs.test.ts`   |
| Cross-workspace / cross-owner access | Global auth + owner/workspace check (`401`/`404`) + scoped `ConversionCache`                   | `apps/api/test/jobs-and-storage-wave4.test.ts` |
| Expired temp directories             | `StorageLifecycleManager.cleanupExpiredTempDirectories()` with `dryRun`                        | `packages/core/test/background-jobs.test.ts`   |
| Existing API & Realtime suites       | 32/32 existing API test files + 209 tests + Wave 3 realtime tests                              | `pnpm --filter @meetstack/api test`            |
