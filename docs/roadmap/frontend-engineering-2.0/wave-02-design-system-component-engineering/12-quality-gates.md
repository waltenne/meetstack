# 12 — Quality Gates

| Gate | Status | Evidence |
| :--- | :---: | :--- |
| `pnpm --filter @meetstack/ui typecheck` | PASS | Exit 0 |
| `pnpm --filter @meetstack/ui test` | PASS | 3/3 files, 47/47 tests passed |
| `pnpm --filter @meetstack/ui build` | PASS | Exit 0 |
| `pnpm --filter @meetstack/web build` | PASS | Exit 0, built in 27.74s |
| `hsl(undefined)` check in src & dist | PASS | 0 occurrences |
| `node scripts/validate-docs.mjs` | PASS | 40 EN + 40 PT-BR docs verified |
| `node scripts/validate-i18n.mjs` | PASS | 10 namespaces, 1,385 keys matched |
| `node scripts/agents/validate-workflow.mjs` | PASS | All canonical checks passed |
| Full monorepo lint / format:check / Playwright E2E / OCI build | PENDING / NOT EXECUTED | Scoped to CI / follow-up local run |
