# 09 — Load Testing Report

- **Command**: `pnpm --filter @meetstack/api exec vitest run test/wave5-observability-performance-certification.test.ts`
- **Result**: 250 concurrent `GET /api/tools` completed in `36.2ms` total (`p50=35.8ms`, `p95=36.0ms`, `p99=36.0ms`, `0` 5xx errors).
- Extended multi-module soak campaigns (Live Quiz, Word Cloud, Mascot Racer, PDF/PPTX) remain available in the scheduled/manual performance workflow.
