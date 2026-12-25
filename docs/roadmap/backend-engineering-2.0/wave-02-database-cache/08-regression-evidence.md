# 08 — Regression Evidence

## Quality Gates Executed

- **Wave 2 Unit + Real PostgreSQL 16 + Real Redis 7 Integration Tests**:
  `DATABASE_URL=... REDIS_URL=... pnpm --filter @meetstack/core exec vitest run test/wave2-db-cache-engineering.test.ts` — **5/5 passed**.
- **Migration Upgrade & Fresh Install Validation**:
  `pnpm --filter @meetstack/core db:migrate` applied `0013_wave2_performance_indexes.sql` cleanly over existing seeded data and verified all 3 indexes in `pg_indexes`.
- **Workspace Build, Typecheck, and Lint**:
  `pnpm build && pnpm typecheck && pnpm lint` — verified across all workspaces.
- **Documentation & Workflow Validators**:
  `pnpm docs:index && node scripts/validate-docs.mjs && node scripts/agents/validate-workflow.mjs` — verified.
