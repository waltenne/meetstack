# MeetStack — Backend Engineering 2.0

**Branch**: `perf/backend-engineering-2.0`  
**Base**: `origin/main` (`dc3a16c`, v0.3.5)  
**Status**: Implemented & Verified (Local Quality Gates + Independent Audit)

## Executive Summary

Backend Engineering 2.0 delivers targeted, evidence-backed improvements across data integrity, PostgreSQL/Drizzle persistence, Fastify HTTP performance, Redis caching, Socket.IO realtime hot paths, Slidev SSRF hardening, DocumentConverter efficiency, graceful shutdown, and lightweight observability—while strictly preserving MeetStack's Local-First, Self-Hosted modular monolith architecture.

## Key Improvements Implemented

1. **Definitive `sessions_code_unique` Resolution (`packages/core`)**
   - **Root Cause**: Check-then-act TOCTOU race in `SessionService.createSession` combined with `PostgresSessionRepository.findByPublicCode` filtering out expired rows while expired rows still occupied `sessions_code_unique` in PostgreSQL.
   - **Fix**: Added `SessionCodeConflictError`, mapped PostgreSQL `23505` (`sessions_code_unique`) in `PostgresSessionRepository.save()`, switched `unexpired()` to database `now()`, and wrapped `SessionService.createSession()` in a bounded retry loop on `SessionCodeConflictError`.

2. **PostgreSQL & Drizzle Optimization (`packages/core`)**
   - Added `idle_in_transaction_session_timeout` (30s), `query_timeout` (15s), `lock_timeout` (5s), and `keepAliveInitialDelayMillis` (10s) to `resolveDatabaseConfig`.
   - Replaced silent `pool.on("error", () => undefined)` with structured error logging outside test environments.
   - Fixed `PostgresIdentityRepository.updateUser` `23505` mapping so `users_username_normalized_unique` throws `UsernameAlreadyExistsError` instead of `EmailAlreadyExistsError`.
   - Eliminated 100+ sequential `INSERT` round trips in `PostgresRbacRepository.ensureSeeded()` using 3 batch inserts + in-flight promise deduplication.
   - Eliminated redundant `deck_snapshot` JSONB re-validation and re-writes on every slide navigation/reaction/timer mutation in `PostgresPresentationRepository.mutateSession()`.

3. **Fastify HTTP Performance, Lifecycle & Observability 2.0 (`apps/api`)**
   - Configured `keepAliveTimeout: 65000`, `headersTimeout: 66000`, `requestTimeout: 120000`, `connectionTimeout: 10000`.
   - Added `genReqId` honoring incoming `x-request-id` / `x-correlation-id` headers (with safe regex validation) and echoing `x-request-id` in `onSend`.
   - Parallelized `/health` and `/health/ready` dependency checks (`Promise.all`).
   - Added `monitorEventLoopDelay` telemetry to `/health/live` (`eventLoopLagP95Ms`) and a zero-dependency Prometheus `/metrics` endpoint (HTTP counters, event loop lag p95, RSS, V8 heap, cache hits/misses).
   - Hardened graceful shutdown in `apps/api/src/index.ts` (`isShuttingDown` guard, `clearInterval(tunnelInterval)`, `await cache.quit()`, 10s forced exit timeout).

4. **Redis & Cache Engineering (`packages/core`)**
   - Replaced O(N) full-Map expiration sweep on every `localSet()` with O(1) lazy eviction on capacity pressure.
   - Added `hits`, `misses`, `errors`, `memoryEntries`, and `remoteStatus` telemetry via `getStats()`.
   - Added graceful `quit(timeoutMs)` with fallback to `disconnect()`.

5. **Realtime Engine 2.0 (`apps/api`)**
   - Eliminated per-packet DB/RBAC queries on high-frequency host Socket.IO events (e.g., 30 Hz `presentation:pointer`) via a 5-second verified-session cache in `bindSocketIdentity`, preserving immediate revocation on `onPermissionsChanged` and session expiry timers.

6. **Security Hardening & Document Processing (`apps/api`, `modules/live-presentations`)**
   - Added cloud metadata SSRF blocking (`169.254.169.254`, `169.254.170.2`, `metadata.google.internal`, `fd00:ec2::254`) and `.max(500)` `slideCount` bound on Slidev JSON import while preserving Local-First `localhost`/LAN support.
   - Cached `pdfinfo`, `pdftoppm`, and `libreoffice` binary availability probes in `DocumentConverter` to avoid spawning 2–3 subprocesses per conversion.

## Benchmark Comparison (Before vs After)

Hardware: 12 vCPU, 31 GiB RAM, Node.js `v24.15.0`, Linux.

| Metric                   | Baseline (`dc3a16c`) | After Backend 2.0 | Delta      |
| ------------------------ | -------------------- | ----------------- | ---------- |
| Event Loop Lag p95       | 17.07 ms             | 14.73 ms          | **-13.7%** |
| Event Loop Lag p99       | 21.27 ms             | 15.23 ms          | **-28.4%** |
| Heap Used (post-bench)   | 82.75 MB             | 74.50 MB          | **-10.0%** |
| `/health` p99 (25 conc.) | 98.68 ms             | 83.58 ms          | **-15.3%** |

## Non-Implementation Decisions (ADR Summary)

- **No PgBouncer / Kafka / RabbitMQ / Microservices**: Local-First single-instance and low-cost meetup hardware requirements are met cleanly with tuned `pg.Pool` + PostgreSQL 16 + Redis 7.
- **No Mandatory External Observability Stack**: `/metrics` exposes standard Prometheus text format directly with zero external collector requirement.
- **No Unindexed Mass-Indexing Migration**: Deferred schema migration changes to a dedicated DB migration PR so `perf/backend-engineering-2.0` remains zero-downtime and backward-compatible with v0.3.5 schemas.

## Waves

- **Wave 1 (PR #81)**: Foundation — DB integrity (`sessions_code_unique`), API/Realtime performance, security & observability (merged to `main`).
- **Wave 2 (`perf/database-cache-engineering`)**: [Database & Cache Engineering](wave-02-database-cache/README.md) — Intelligent indexing (`0013`), N+1 elimination, centralized `23505` handling, Redis Cache 2.0 (`getOrSet`, `maxPayloadBytes`, O(1) incremental expiry), and DB/Cache `/metrics` observability.
- **Wave 3 (`perf/realtime-security-engineering`)**: [Realtime & Security Engineering](wave-03-realtime-security/README.md) — Socket.IO `connectionStateRecovery`, Word Cloud state sync, RBAC atomic optimistic locking, Redis `dirtyExactKeys` batch-`DEL` closure, and realtime `/metrics` observability.
