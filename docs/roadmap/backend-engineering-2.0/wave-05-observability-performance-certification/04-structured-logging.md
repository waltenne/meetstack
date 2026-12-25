# 04 — Structured Logging

- `apps/api/src/server.ts` attaches `x-request-id` correlation headers and redacts tokens, cookies, passwords, and authorization headers.
- `BackgroundJobEngine` emits structured warning logs (`component: "background-job-engine"`, `operation`, `jobId`, truncated `errorMessage`) via `onError` callback.
