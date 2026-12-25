# 02 — Query & Index Audit

## Approved Indexes (`0013_wave2_performance_indexes.sql`)

| Index                           | Table & Columns                      | Justification                                                                                                                                                                  |
| ------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sessions_expires_at_idx`       | `sessions (expires_at)`              | Converts full `Seq Scan` on active session lookups (`expires_at IS NULL OR expires_at > now()`) into `Bitmap Index Scan`, cutting buffer reads by 81.2%.                       |
| `presentations_deck_id_idx`     | `presentations (deck_id)`            | Indexes the `ON DELETE RESTRICT` foreign key to `presentation_decks.id`, eliminating full table scans on deck deletion checks and deck-to-presentation lookups (-75% buffers). |
| `user_roles_user_workspace_idx` | `user_roles (user_id, workspace_id)` | Directly serves `getUserEffectivePermissions` (`WHERE user_id = $1 AND workspace_id IN (...)`) and `setUserRoles` (`DELETE WHERE user_id = $1 AND workspace_id = $2`).         |

## Migration Strategy & Locking

- Implemented in `packages/core/drizzle/0013_wave2_performance_indexes.sql` and registered in `packages/core/drizzle/meta/_journal.json` (`idx: 13`).
- Uses `CREATE INDEX IF NOT EXISTS` for idempotent fresh installations and upgrades.
- Because Drizzle's migrator executes each migration inside a transaction block (where PostgreSQL disallows `CREATE INDEX CONCURRENTLY`), operators running very large external PostgreSQL instances may pre-create these three indexes with `CREATE INDEX CONCURRENTLY IF NOT EXISTS` prior to running `pnpm --filter @meetstack/core db:migrate`.
