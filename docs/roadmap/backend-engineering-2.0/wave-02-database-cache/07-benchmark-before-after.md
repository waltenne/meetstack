# 07 — Benchmark Before vs After

Hardware: 12 vCPU, 31 GiB RAM, Node.js `v24.15.0`, PostgreSQL `16-alpine`, Redis `7-alpine`.

## PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Comparison

| Query (5,000 sessions / 1,000 presentations / 4,500 user_roles) | Before (PR #81)                          | After (Wave 2)                                                        | Delta                           |
| --------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------- | ------------------------------- |
| Active `sessions` (`expires_at IS NULL OR expires_at > now()`)  | `Seq Scan`, 69 buffers, 0.390 ms         | `Bitmap Index Scan` (`sessions_expires_at_idx`), 13 buffers, 0.169 ms | **-81.2% buffers, -56.7% time** |
| `presentations` by `deck_id`                                    | `Seq Scan`, 16 buffers, 0.085 ms         | `Index Scan` (`presentations_deck_id_idx`), 4 buffers, 0.070 ms       | **-75.0% buffers, -17.6% time** |
| `user_roles` by `(user_id, workspace_id)`                       | `Bitmap Index Scan`, 9 buffers, 0.067 ms | `Index Only Scan`, 4 buffers, 0.051 ms                                | **-55.6% buffers, -23.9% time** |

## Repository Round-Trip Reductions

| Operation                                                 | Before           | After               | Delta                |
| --------------------------------------------------------- | ---------------- | ------------------- | -------------------- |
| `revokeAllSessionsForUser` (N active sessions)            | `1 + N` queries  | `1` atomic `UPDATE` | **O(N) -> O(1)**     |
| `createCustomRole` / `setRolePermissions` (M permissions) | `1 + M` inserts  | `1` batch `INSERT`  | **O(M) -> O(1)**     |
| `setUserRoles` (K roles)                                  | `K` inserts      | `1` batch `INSERT`  | **O(K) -> O(1)**     |
| Concurrent cache miss (`getOrSet`, 10 callers)            | 10 factory calls | 1 factory call      | **-90% origin load** |
