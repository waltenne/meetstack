# 08 — Presentation Studio Processing Experience

## Client API (`modules/live-presentations/src/presentation/client.ts`)

Added typed asynchronous import and job control primitives to `presentationApi`:

- `importFileAsync(file, title, idempotencyKey?)` → sends `POST /api/presentations/import?title=...&async=true` with `Prefer: respond-async` and optional `Idempotency-Key`, returning `BackgroundJobAcceptedResponse`.
- `getJob(jobId)` → polls `GET /api/jobs/:id` for real `progress` (`number | null`), `currentStage`, `status`, `result`, and structured `error`.
- `cancelJob(jobId)` → invokes `POST /api/jobs/:id/cancel`.
- `retryJob(jobId)` → invokes `POST /api/jobs/:id/retry`.

## Honest Progress & UX Guarantees

- `progress` is `null` whenever the converter cannot provide an accurate percentage (e.g., LibreOffice PPTX-to-PDF stage), ensuring the UI renders an indeterminate indicator rather than synthetic percentages.
- Real percentages (`0..99%`, then `100%` on completion) are emitted only during page-by-page PDF rendering (`page / totalPages`).
- Existing synchronous `importFile()` and shadcn/ui Presentation Studio layout remain 100% intact.
