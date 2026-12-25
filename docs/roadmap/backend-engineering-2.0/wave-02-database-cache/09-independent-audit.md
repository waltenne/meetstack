# 09 — Independent Audit

## Scope

Independent read-only audit conducted by a separate read-only agent reviewing all Wave 2 changes across `packages/core` and `apps/api`.

## Findings & Remediation

- **Critical**: 0
- **High**: 0
- **Medium (4 identified, 2 remediated immediately, 2 tracked)**:
  1. **Remediated** — `PostgresRbacRepository.createCustomRole` `23505` constraint name: updated to match both `roles_slug_unique` (Drizzle push) and `roles_slug_key` (SQL migration `0010`).
  2. **Remediated** — `RedisCache.getOrSet` stampede race window: moved `this.inFlight` check ahead of `this.get(key)` and validated `key`/`ttlSeconds` upfront so concurrent bursts on cold keys collapse into a single remote `GET` + `factory()` call.
  3. **Tracked (Pre-existing)** — `PostgresRbacRepository.updateCustomRole` optimistic locking (`expectedVersion`) is currently enforced at the service layer (`RbacService`); moving it into the SQL `WHERE` clause is tracked for a dedicated IAM/RBAC hardening PR.
  4. **Tracked (Pre-existing)** — `RedisCache.dirtyPatterns` unbounded growth / `SCAN` per exact key on reconnect is tracked for a future Redis resilience pass.
- **Low (3 identified, 2 remediated immediately)**:
  5. **Remediated** — `RedisCache.localSet` incremental cleanup no longer breaks on the first non-expired head entry, inspecting all 8 sampled entries.
  6. **Remediated** — `/metrics` now reads `cache.getStats()` from the resolved cache instance instead of `options.cache?.getStats()`.
  7. **Documented** — `CONCURRENTLY` index pre-creation runbook noted in `0013_wave2_performance_indexes.sql` and `02-query-and-index-audit.md` for very large external PostgreSQL deployments.

## Verified Clean

- Zero PII or secrets exposed on `/metrics` (fail-closed behind `modules.manage` permission).
- `revokeAllSessionsForUser`, `PostgresRaffleRepository`, `PostgresPresentationRepository`, and `createDatabase().getPoolStats()` verified SQL-correct and safe.
