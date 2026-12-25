# 07 — API & Realtime Job Progress

## HTTP Contracts (`apps/api/src/job-routes.ts`, `packages/contracts/src/jobs.ts`)

- **Async Import Opt-In**: `POST /api/presentations/import?async=true` (or `Prefer: respond-async`) returns `202 Accepted` with `{ jobId, status, pollUrl, cancelUrl }`. Synchronous calls without `async=true` remain 100% backward-compatible.
- `GET /api/jobs` — Lists jobs scoped to the authenticated owner and workspace.
- `GET /api/jobs/:id` — Returns job status, real progress (`0..100` or `null`), `currentStage`, `result`, and structured `error`. Returns `404` for jobs belonging to other owners/workspaces.
- `POST /api/jobs/:id/cancel` — Requests cooperative cancellation.
- `POST /api/jobs/:id/retry` — Re-queues `FAILED` or `CANCELLED` jobs (`202 Accepted`).

## Socket.IO Realtime Progress (`/jobs` namespace)

- Clients subscribe via `job:subscribe` with `{ jobId, workspaceId, ownerId }` and receive an immediate state snapshot (`job:progress`) for seamless reconnect recovery.
- Progress emissions are throttled (`400ms` minimum interval per job) while terminal transitions (`COMPLETED`, `FAILED`, `CANCELLED`) are emitted immediately.
- Polling `GET /api/jobs/:id` remains available as a deterministic fallback.
