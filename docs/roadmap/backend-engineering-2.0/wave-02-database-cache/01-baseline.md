# 01 — PostgreSQL & Redis Baseline

## Environment

- **PostgreSQL**: `postgres:16-alpine` (disposable container, `pg_stat_statements` enabled)
- **Redis**: `redis:7-alpine` (`--maxmemory 128mb --maxmemory-policy allkeys-lru`)
- **Schema Inventory**: 41 tables, 97 indexes prior to Wave 2 (`0000` through `0012` migrations)

## Representative Dataset

- `sessions`: 5,000 rows (4,500 expired, 500 active)
- `presentation_decks`: 1,000 rows
- `presentations`: 1,000 rows linked to `presentation_decks`
- `users`: 500 rows; `user_roles`: 4,500 rows across `global`, `ws-1`, `ws-2`

## Baseline `EXPLAIN (ANALYZE, BUFFERS)` Findings

| Query                                                          | Baseline Plan                                             | Buffers (Shared) | Execution Time | Root Cause                                          |
| -------------------------------------------------------------- | --------------------------------------------------------- | ---------------- | -------------- | --------------------------------------------------- |
| Active `sessions` (`expires_at IS NULL OR expires_at > now()`) | `Seq Scan on sessions` (4,500 rows removed by filter)     | 69 hit           | 0.390 ms       | No index on `sessions.expires_at`                   |
| `presentations` by `deck_id`                                   | `Seq Scan on presentations` (999 rows removed by filter)  | 16 hit           | 0.085 ms       | Unindexed FK `presentations.deck_id`                |
| `user_roles` by `(user_id, workspace_id)`                      | `Bitmap Index Scan` on `(user_id, role_id, workspace_id)` | 9 hit            | 0.067 ms       | `role_id` sits between `user_id` and `workspace_id` |
