# 09 — Security Hardening

## Controls Verified

- **Authentication & Workspace Isolation**: All `/api/jobs*` and `/api/presentations/import*` endpoints are protected by global `auth-middleware.ts`, which strips client-spoofed `x-workspace-id` headers and enforces authenticated `request.auth.workspaceId`.
- **Job Ownership**: `GET /api/jobs/:id`, `POST /api/jobs/:id/cancel`, and `POST /api/jobs/:id/retry` enforce `job.ownerId === scope.ownerId && job.workspaceId === scope.workspaceId`, returning `404` on mismatch to prevent ID enumeration.
- **Conversion Cache Isolation**: `ConversionCacheRepository` keys every entry by `(workspaceId, ownerId, contentHash, format, converterVersion, paramsHash)` — cross-workspace and cross-owner reuse is impossible.
- **Magic Bytes & Size Limits**: Streaming upload validates magic bytes (`%PDF-`, ZIP/PPTX `PK\x03\x04`, PNG/JPEG/GIF/WEBP) and enforces `STORAGE_MAX_BYTES` (15 MiB) before S3 upload or job enqueue.
- **Subprocess & Sandbox Hardening**: `SandboxedDocumentConverter` preserves `bwrap` (`--unshare-all --cap-drop ALL --clearenv` + `prlimit`) and uses isolated per-run LibreOffice profiles (`lo-profile-${runId}`), preventing command injection, symlink traversal, and cross-conversion interference.
- **Slidev Security**: Preserves `zip-guard`, `validateSlidevArchiveEntries`, opaque-origin sandbox CSP, and SSRF protections.
