# 04 — Data Integrity & Concurrency

## Centralized PostgreSQL Unique Violation Handling

Introduced `packages/core/src/db/pg-errors.ts` with `getPgErrorInfo(error)` and `isPgUniqueViolation(error, constraint?)` to uniformly handle both direct `pg` `DatabaseError` and Drizzle-wrapped `error.cause` objects.

## `23505` Inventory & Consolidation

| Repository                                             | Constraint(s)                                                         | Domain Error                                             |
| ------------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------- |
| `PostgresSessionRepository.save`                       | `sessions_code_unique`                                                | `SessionCodeConflictError`                               |
| `PostgresPresentationRepository.createSession`         | `sessions_code_unique`                                                | `PresentationCodeCollisionError`                         |
| `PostgresRaffleRepository.createSession`               | `sessions_code_unique`                                                | `RaffleCodeCollisionError`                               |
| `PostgresRaffleRepository.addParticipant`              | `participants_raffle_name_unique`, `participants_raffle_phone_unique` | `RaffleConflictError` (new in Wave 2)                    |
| `PostgresRbacRepository.createCustomRole`              | `roles_slug_unique`                                                   | `ROLE_ALREADY_EXISTS:<slug>` (new in Wave 2)             |
| `PostgresIdentityRepository.createUser` / `updateUser` | `users_email_normalized_unique`, `users_username_normalized_unique`   | `EmailAlreadyExistsError` / `UsernameAlreadyExistsError` |

## Real-PostgreSQL Concurrency Tests

Verified in `packages/core/test/wave2-db-cache-engineering.test.ts` against a live PostgreSQL 16 instance:

- 3 concurrent `PostgresSessionRepository.save` calls with the same public code -> 1 succeeds, 2 throw `SessionCodeConflictError`.
- 2 concurrent `PostgresRaffleRepository.addParticipant` calls with the same name -> 1 succeeds, 1 throws `RaffleConflictError`.
- Atomic `revokeAllSessionsForUser` revokes all active sessions except `exceptSessionId` in a single statement.
