# 17 — Production Storage Lifecycle Management (Wave 4B)

## Scheduled Integration

`StorageLifecycleManager` is wired into `BackgroundJobEngine` in `apps/api/src/server.ts` as the `"storage.cleanup"` job handler:

- **Mutual Exclusion**: `StorageLifecycleManager` guards `runMaintenance` with an in-flight lock (`skippedConcurrent: true` if already running) and `BackgroundJobEngine` limits `"storage.cleanup"` concurrency to `1`.
- **Authorized Prefixes Only**: `cleanupOrphanObjects` strictly enforces an allowlist (`tmp/`, `staging/jobs/`), rejecting any unauthorized prefix.
- **Active Job Protection**: Before scanning, the handler queries `jobRepository.listActiveStagingKeys()` (covering `QUEUED`, `PROCESSING`, `CANCEL_REQUESTED`, and retryable `FAILED` jobs) and passes them as `referencedKeys` so active staging files are never deleted.
- **Bounded Execution**: `maxObjectsPerRun` (default `500`) caps deletions per cycle.
- **Safe Default (Dry-Run)**: Automatic deletion defaults to `dryRun: true` unless `MEETSTACK_STORAGE_CLEANUP_DRY_RUN=false` is explicitly configured.
- **Database Retention**: Each cycle also purges expired `conversion_cache` entries and terminal `background_jobs` older than 7 days.
