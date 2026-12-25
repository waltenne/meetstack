# 06 — Health, Readiness & Recovery

- `GET /health/live`: Liveness probe (always `200` while event loop is responsive; reports `eventLoopLagP95Ms`).
- `GET /health/startup`: Startup readiness probe (`200` when configured dependencies are healthy, `503` otherwise).
- `GET /health/ready` & `GET /health`: Full dependency health (`database`, `redis`, `storage`, `backgroundJobs`, `documentProcessing`); returns `503` with `status: "degraded"` when a required dependency is unavailable.
- Verified in `apps/api/test/wave5-observability-performance-certification.test.ts` (PASS).
