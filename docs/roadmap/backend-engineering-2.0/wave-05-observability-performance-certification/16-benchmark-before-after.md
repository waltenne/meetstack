# 16 — Benchmark Before / After

- Added low-overhead observability hooks (`onRequest`/`onResponse` `hrtime.bigint()` + 512-sample ring buffer) with negligible latency impact (`36.0ms` p95 for 250 concurrent requests).
