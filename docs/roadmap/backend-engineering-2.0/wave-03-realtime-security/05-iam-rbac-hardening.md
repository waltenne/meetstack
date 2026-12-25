# 05 — IAM & RBAC Hardening

## Optimistic Locking Remediation (`PostgresRbacRepository.updateCustomRole`)

Remediated the MEDIUM finding from Wave 2's independent audit:

- **Before**: `updateCustomRole` filtered only by `eq(rolesTable.id, roleId)`, leaving a TOCTOU race for concurrent role edits and relying solely on `RbacService`'s pre-check for `expectedVersion` and `isSystem`.
- **After** (`packages/core/src/iam/rbac-repository.ts`):
  - Enforces `eq(rolesTable.isSystem, false)` and `eq(rolesTable.version, patch.expectedVersion)` atomically inside the SQL `UPDATE ... WHERE ... RETURNING *` statement (and in `InMemoryRbacRepository.updateCustomRole`).
  - When `expectedVersion` is provided and 0 rows are updated while the custom role still exists, throws `IamError("A role foi alterada por outro administrador.", "ROLE_VERSION_CONFLICT", 409)` — preserving exact domain error contracts and preventing lost updates.
