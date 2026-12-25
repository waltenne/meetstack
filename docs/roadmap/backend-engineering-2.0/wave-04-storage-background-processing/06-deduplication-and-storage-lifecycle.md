# 06 — Content Deduplication & Storage Lifecycle

## Conversion Cache (`packages/core/src/jobs/conversion-cache.ts`)

- **Cache Key**: `(workspaceId, ownerId, contentHash, format, converterVersion, paramsHash)`.
- **Strict Isolation**: Every lookup and write is scoped by `workspaceId` and `ownerId`. Documents processed by one workspace or user are never reused by another.
- **Invalidation**: Automatic invalidation on `DOCUMENT_CONVERTER_VERSION` bump or `expiresAt` TTL expiration (7 days default).

## Storage Lifecycle Management (`packages/core/src/storage/storage-lifecycle.ts`)

- `cleanupIncompleteMultipartUploads()`: Aborts multipart uploads older than `multipartMaxAgeMs` (default 6h).
- `cleanupExpiredTempDirectories()`: Removes expired `meetstack-*` temp directories older than `tempDirMaxAgeMs` (default 2h).
- `cleanupOrphanObjects(prefix, referencedKeys)`: Deletes unreferenced objects older than `minAgeMs` (default 1h) in batches, **never deleting any key present in `referencedKeys`**.
- **Dry-Run Support**: All maintenance routines support `dryRun: true` for safe auditing before destructive execution.
