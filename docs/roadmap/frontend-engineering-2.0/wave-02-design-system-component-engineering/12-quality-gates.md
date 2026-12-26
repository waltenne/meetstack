# 12 — Quality Gates

| Gate | Status | Evidence |
| :--- | :---: | :--- |
| `pnpm format:check` (global) | PASS | Exit 0 across entire monorepo |
| `pnpm typecheck` (global) | PASS | 20/20 workspace tasks successful, 0 errors |
| `pnpm lint` (global) | PASS | Exit 0 (0 errors, 81 pre-existing warnings) |
| `node --test scripts/ci/validate-web-css.test.mjs` | PASS | 5/5 passed (6 families, 12 blocks, 0 `hsl(undefined)`, a11y, isolation, `<= 210,000 bytes raw`) |
| `pnpm --filter @meetstack/ui test` | PASS | 3/3 files, 47/47 tests passed |
| `pnpm --filter @meetstack/module-live-interactions build` | PASS | Exit 0 |
| `pnpm --filter @meetstack/module-live-presentations build` | PASS | Exit 0 |
| `pnpm --filter @meetstack/web build` | PASS | Exit 0, `index-DzaXJUGF.css` 199,692 bytes raw |
| `node scripts/validate-docs.mjs` | PASS | 40 EN + 40 PT-BR docs verified |
| `node scripts/validate-i18n.mjs` | PASS | 10 namespaces, 1,385 keys matched |
| `node scripts/agents/validate-workflow.mjs` | PASS | All canonical checks passed |
| Disposable Docker + OCI build + Playwright E2E (18 Wave 1 scenarios) + Visual matrix | NOT EXECUTED | Pending local/CI runtime certification |
| 5 independent read-only Facade reviewer audits | NOT EXECUTED | Pending independent audit execution |
