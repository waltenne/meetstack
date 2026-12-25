# 06 — Resilience & Observability

## Redis Resilience

- **Graceful Degradation (Local-First / Non-Strict Mode)**: When Redis is unreachable or times out, `RedisCache` falls back to bounded local memory without disrupting authorization, raffles, rankings, or presentations (PostgreSQL remains the authoritative source of truth).
- **Strict Mode (External/Distributed)**: Throws `RedisUnavailableError` immediately when Redis is unavailable, verified against an unreachable port in `wave2-db-cache-engineering.test.ts`.
- **Dirty-Pattern Reconciliation**: Keys written or invalidated during Redis downtime are tracked in `dirtyPatterns` and reconciled upon reconnection.

## Database & Cache Observability (`/metrics`)

Extended `createDatabase` (`packages/core/src/db/client.ts`) with `getPoolStats()` and wired it into `apps/api/src/server.ts` `/metrics`:

- **PostgreSQL Pool**:
  - `meetstack_db_pool_total_connections`
  - `meetstack_db_pool_idle_connections`
  - `meetstack_db_pool_waiting_clients`
  - `meetstack_db_pool_errors_total`
- **Redis & Local Cache**:
  - `meetstack_cache_hits_total`, `meetstack_cache_local_hits_total`, `meetstack_cache_remote_hits_total`
  - `meetstack_cache_misses_total`, `meetstack_cache_errors_total`, `meetstack_cache_evictions_total`
  - `meetstack_cache_memory_entries`, `meetstack_cache_memory_capacity`
  - `meetstack_cache_remote_latency_ms`

No secrets, PII, or high-cardinality labels are exposed.
