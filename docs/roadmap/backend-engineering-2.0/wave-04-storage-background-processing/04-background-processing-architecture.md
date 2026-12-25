# 04 — Background Processing Architecture (ADR)

## Context

Heavy operations (PDF/PPTX conversion, Slidev packaging, storage cleanup, report exports) previously ran synchronously inside HTTP handlers, blocking connections for up to 300s and risking timeouts or memory pressure.

## Options Evaluated

1. **PostgreSQL-backed Persistent Job Queue (`FOR UPDATE SKIP LOCKED`) + In-Process `BackgroundJobEngine` (with optional dedicated worker mode) + `InMemoryBackgroundJobRepository` fallback**:
   - Zero new runtime infrastructure dependencies.
   - Transactional durability and atomic state transitions in PostgreSQL.
   - Immune to Redis cache eviction policies (`allkeys-lru` configured in Wave 2).
   - 100% compatible with Local-First / offline dev via `InMemoryBackgroundJobRepository`.
2. **BullMQ on Redis**:
   - Requires a separate Redis instance with `noeviction` policy to avoid losing persistent jobs under memory pressure (conflicts with Wave 2's cache Redis).
   - Adds operational overhead for Self-Hosted deployments.
3. **RabbitMQ / Kafka / External Microservice**:
   - Disproportionate operational complexity for a Local-First modular monolith.

## Decision

Adopt **Option 1**: `BackgroundJobEngine` backed by `PostgresBackgroundJobRepository` (`background_jobs` table using `SELECT ... FOR UPDATE SKIP LOCKED`) with `InMemoryBackgroundJobRepository` for offline development and tests.

## Consequences

- **Positive**: ACID durability, zero extra services, safe coexistence with Redis cache, reusable across Live Presentations, CRM, Event Management, and ERP.
- **Trade-off**: Polling interval (`250ms` default) introduces sub-second dispatch latency, acceptable for heavy document/storage jobs.
