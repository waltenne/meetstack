# 07 — Redis Resilience Closure

## Remediation of Wave 2 MEDIUM Finding (`RedisCache.dirtyPatterns`)

In `packages/core/src/cache/redis.ts`:

- **Separated Exact Keys from Wildcard Patterns**: Exact keys written or deleted during Redis downtime are tracked in `dirtyExactKeys` (capped at `5000` entries), while wildcard invalidations use `dirtyPatterns` (capped at `1000` entries).
- **Direct Batch `DEL` on Reconnect**: On reconnection in `ready()`, `dirtyExactKeys` are deleted directly in chunks of 100 via `DEL` (`O(1)` per key, eliminating full-keyspace `SCAN` per key that could trigger `commandTimeout: 1000` loops).
- **Bounded Overflow Collapse (Namespace-Isolated)**: If `dirtyExactKeys` exceeds `maxDirtyEntries` (default `5000`) or `dirtyPatterns` exceeds `1000` during a prolonged outage, the backlog safely collapses **only** to cacheable namespaces (`meetstack:session:*` and `meetstack:presence:*`), strictly preserving `meetstack:rate:*` (rate limiting) and any non-cacheable state. Verified in `packages/core/test/wave3b-closure.test.ts`.
- **Backlog Telemetry**: Exposed `dirtyBacklog` in `getStats()` and `meetstack_cache_dirty_backlog` on `/metrics`.
