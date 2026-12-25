# 16 — RustFS Staging & Crash Recovery (Wave 4B)

## Durable Staging Namespace

Async presentation imports (`POST /api/presentations/import?async=true`) no longer rely on ephemeral `/tmp` directories across job retries or API restarts:

- Source files are streamed to RustFS under an isolated namespace: `staging/jobs/<sha256(workspaceId)[:16]>/<sha256(ownerId)[:16]>/<stagingId>/source.<ext>`.
- SHA-256 checksum and owner/workspace metadata are stored with the object.
- `202 Accepted` is returned **only after** both the RustFS staging upload and the PostgreSQL job record succeed.
- Local `/tmp` request directories are always cleaned up in `finally`.

## Non-Atomic Boundary Compensation

- If `jobEngine.enqueue(...)` fails after the RustFS upload (e.g., PostgreSQL outage or quota exceeded), the uploaded `stagingKey` is immediately deleted in the `catch` block.
- If an `Idempotency-Key` deduplicates the request, the redundant `stagingKey` is immediately deleted.

## Recovery & Execution Idempotency

- Workers download the staged source from RustFS into an ephemeral `meetstack-job-*` temp directory and verify SHA-256 integrity before conversion.
- Before converting, the handler checks `service.getDeck(deckId)`; if a previous attempt already committed the deck before crashing, it replays the result idempotently without duplicating decks or slide artifacts.
- Validated end-to-end against real PostgreSQL 16 and RustFS in `apps/api/test/wave4b-durable-jobs.integration.test.ts` (PASS).
