# 02 — Storage Engine 2.0

## Evolution of `S3StorageAdapter` (`packages/core/src/storage/s3-storage-adapter.ts`)

- **Cooperative Cancellation (`AbortSignal`)**: Both `upload()` and `download()` accept `signal?: AbortSignal`. Aborting an upload calls `upload.abort()` on `@aws-sdk/lib-storage` `Upload` (preventing orphaned multipart parts); aborting a download destroys the underlying `Readable` stream immediately.
- **Consistent Metadata & SHA-256**: `upload()` accepts `metadata?: Record<string, string>`, and `POST /api/storage/upload` persists `sha256` and `tool` metadata alongside the object.
- **Multipart & Backpressure Control**: Configurable `partSize` (default 5 MiB) and `queueSize` (default 2) with `leavePartsOnError: false`.
- **Lifecycle Primitives**: Added `listObjects()`, `listMultipartUploads()`, `abortMultipartUpload()`, and `deleteBatch()` (chunked in batches of 1000 via `DeleteObjectsCommand`).
- **Telemetry**: `getStats()` tracks `bytesUploaded`, `bytesDownloaded`, `uploadCount`, `downloadCount`, `deleteCount`, `failures`, and `abortedTransfers`.
- **RustFS & S3 Compatibility**: Preserves `forcePathStyle`, custom `endpoint`/`publicEndpoint`, and `WHEN_REQUIRED` checksums.

## Route Hardening (`apps/api/src/storage-routes.ts`)

- `POST /api/storage/upload` binds an `AbortController` to `request.raw.once("close")` and combines it with `AbortSignal.timeout(60_000)` in `pipeline()`.
- `GET /api/storage/files/:id` binds an `AbortController` to `request.raw.once("close")` so S3 streams are torn down immediately when clients disconnect.
