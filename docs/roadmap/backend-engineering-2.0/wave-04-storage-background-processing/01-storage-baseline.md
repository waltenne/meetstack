# 01 — Storage & Document Processing Baseline

## Inventory of File & Document Flows

| Flow                 | Entrypoint                                | Storage / Converter               | Baseline Bottlenecks Identified                                                                                                                                                                                  |
| :------------------- | :---------------------------------------- | :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generic Upload       | `POST /api/storage/upload`                | `S3StorageAdapter.upload`         | No `AbortSignal` propagation on client disconnect; SHA-256 not stored in S3 object metadata.                                                                                                                     |
| Generic Download     | `GET /api/storage/files/:id`              | `S3StorageAdapter.download`       | No `AbortSignal` on S3 stream when HTTP client aborts connection.                                                                                                                                                |
| PDF / PPTX Import    | `POST /api/presentations/import`          | `SandboxedDocumentConverter`      | 100% synchronous HTTP (blocks up to 300s); global `active` boolean lock rejects all concurrent conversions with 503; fixed `/tmp/lo-profile` for LibreOffice; no cooperative cancellation or progress reporting. |
| Slidev ZIP Import    | `POST /api/presentations/import/slidev`   | `zip-guard` + `S3StorageAdapter`  | `readFileSync()` loaded every extracted `dist/` asset into RAM before S3 upload.                                                                                                                                 |
| Google Slides Import | `POST /api/presentations/import/external` | `safeFetchWithRedirectValidation` | Synchronous conversion; `arrayBuffer()` loads full PDF in memory.                                                                                                                                                |
| Storage Maintenance  | `POST /api/storage/reconcile`             | `S3StorageAdapter`                | No `listObjects`, `listMultipartUploads`, `abortMultipartUpload`, `deleteBatch`, or expired temp-dir cleanup.                                                                                                    |

## Baseline Summary

- **HTTP Response Time (PDF/PPTX import)**: Coupled directly to full conversion time (10s–180s+ synchronous blocking).
- **Concurrency**: Hard cap of 1 total conversion globally (`active = true`), regardless of PDF vs PPTX.
- **Observability**: Zero storage transfer counters, zero job queue metrics, zero converter subprocess metrics in `/metrics`.
