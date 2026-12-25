export interface PgErrorInfo {
  code?: string;
  constraint?: string;
}

/**
 * Extracts PostgreSQL error code and constraint name from either a direct
 * `pg` DatabaseError or a Drizzle-wrapped error (`error.cause`).
 */
export function getPgErrorInfo(error: unknown): PgErrorInfo {
  if (typeof error !== "object" || error === null) return {};
  const err = error as {
    code?: unknown;
    constraint?: unknown;
    cause?: { code?: unknown; constraint?: unknown };
  };
  const code =
    typeof err.code === "string"
      ? err.code
      : typeof err.cause?.code === "string"
        ? err.cause.code
        : undefined;
  const constraint =
    typeof err.constraint === "string"
      ? err.constraint
      : typeof err.cause?.constraint === "string"
        ? err.cause.constraint
        : undefined;
  return { code, constraint };
}

/**
 * Returns true if the error is a PostgreSQL unique violation (`23505`),
 * optionally matching a specific constraint name or set of constraint names.
 */
export function isPgUniqueViolation(
  error: unknown,
  constraint?: string | readonly string[],
): boolean {
  const info = getPgErrorInfo(error);
  if (info.code !== "23505") return false;
  if (!constraint) return true;
  if (typeof constraint === "string") return info.constraint === constraint;
  return info.constraint !== undefined && constraint.includes(info.constraint);
}
