# 03 — Database & Repository Optimizations

## N+1 & Round-Trip Eliminations

1. **`PostgresIdentityRepository.revokeAllSessionsForUser`** (`packages/core/src/iam/repository.ts`):
   - **Before**: Executed 1 `SELECT` to fetch all active session IDs, followed by N sequential `UPDATE` queries in a `for` loop (`O(N)` round trips).
   - **After**: Single atomic `UPDATE auth_sessions SET revoked_at = $1, revoked_reason = $2 WHERE user_id = $3 AND revoked_at IS NULL [AND id <> $4] RETURNING id` (`O(1)` round trips).

2. **`PostgresRbacRepository.createCustomRole` & `setRolePermissions`** (`packages/core/src/iam/rbac-repository.ts`):
   - **Before**: Selected all columns from `permissions`, then inserted `role_permissions` one row at a time in a `for` loop.
   - **After**: Projects only `{ id: permissionsTable.id }` and performs a single batch `INSERT ... VALUES (...) ON CONFLICT DO NOTHING`.

3. **`PostgresRbacRepository.setUserRoles`** (`packages/core/src/iam/rbac-repository.ts`):
   - **Before**: Inserted `user_roles` one row at a time in a `for` loop.
   - **After**: Single batch `INSERT ... VALUES (...) ON CONFLICT DO NOTHING`.

4. **`PostgresRaffleRepository.getSnapshot`** (`packages/core/src/repositories/postgres-raffle-repository.ts`):
   - **Before**: Compared `sessions.expiresAt` against client `new Date()`.
   - **After**: Uses database `now()` (`sql\`${sessions.expiresAt} > now()\``) for clock consistency with `PostgresSessionRepository` and `PostgresPresentationRepository`.

## Connection Pool Assessment

- PR #81's `resolveDatabaseConfig` (`max: 10`, `connectionTimeoutMillis: 3000`, `idleTimeoutMillis: 30000`, `statement_timeout: 10000`, `idle_in_transaction_session_timeout: 30000`, `query_timeout: 15000`, `lock_timeout: 5000`, `keepAlive: true`) remains appropriate for self-hosted meetup hardware.
- **PgBouncer Decision**: Not introduced; no connection saturation observed under target workloads, preserving zero-extra-daemon self-hosted simplicity.
