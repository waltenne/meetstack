# 03 — Document Processing Engine 2.0

## `SandboxedDocumentConverter` (`modules/live-presentations/src/infrastructure/document-converter.ts`)

- **Versioned Converter (`DOCUMENT_CONVERTER_VERSION = "2.0.0"`)**: Used as part of the `ConversionCache` key so converter upgrades invalidate stale cached artifacts automatically.
- **Per-Type Concurrency Control**: Replaced the single global `active` boolean with independent `maxPdfConcurrency` (default `2`) and `maxPptxConcurrency` (default `1`), preventing a slow PPTX conversion from blocking PDF imports.
- **LibreOffice Isolation (PPTX)**: Uses a unique per-run profile (`-env:UserInstallation=file:///tmp/lo-profile-${runId}`) with `--headless --norestore --nolockcheck` to prevent profile lock contention.
- **Subprocess Lifecycle & Cleanup**: Tracks all active `ChildProcess` handles in `activeChildren`, terminating them via `SIGTERM` (and `SIGKILL` after 2s) on `AbortSignal`, timeout, or `shutdown()`.
- **Real Progress Reporting**: Exposes `onProgress(page, totalPages, stage)` reporting real page rendering progress without synthetic percentages.
- **Slidev Streaming (`apps/api/src/presentation-import-routes.ts`)**: Preserves Universal QR Entry N+1, Audience Welcome Screen, Bridge Protocol, ZIP Guard, and sandbox CSP; streams extracted assets larger than 256 KiB via `createReadStream()` with `contentLength` and `contentType`.
