# 12 — Quality Gates

- **Base SHA (Wave 1 frozen):** `b0f3141415c2901db1e242f66e4c77620dcf84f2`
- **Remediated Code / OCI SHA:** `f309355fb4f78ddc5138e0a0b17fcce0f46d0bd9`
- **Frozen Certification Candidate SHA:** `93748edd44bdf9ae1fac2f3c8fb818ed508e62ea` (reconciled in this docs-only commit)

| Gate                                                                    |         Status         | Evidence                                                                                                                                                               |
| :---------------------------------------------------------------------- | :--------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` (global)                                            |          PASS          | Exit 0 across entire monorepo                                                                                                                                          |
| `pnpm typecheck` (global)                                               |          PASS          | 20/20 workspace tasks successful, 0 errors                                                                                                                             |
| `pnpm lint` (global)                                                    |          PASS          | Exit 0 (0 errors, 81 pre-existing warnings)                                                                                                                            |
| `node --test scripts/ci/build-checks/validate-web-css.test.mjs`         |          PASS          | 5/5 passed (6 families, 12 blocks, 0 `hsl(undefined)`, a11y, real split-chunk isolation, `<= 210,000 bytes raw`, wired after `pnpm build` in CI)                       |
| `node --test scripts/ci/*.test.mjs`                                     |          PASS          | 5/5 passed (dist-independent)                                                                                                                                          |
| `pnpm --filter @meetstack/ui test`                                      |          PASS          | 3/3 files, 47/47 tests passed                                                                                                                                          |
| `pnpm --filter @meetstack/web test`                                     |          PASS          | 8/8 files, 41/41 tests passed                                                                                                                                          |
| `pnpm --filter @meetstack/module-live-interactions build`               |          PASS          | Exit 0 (copies `quiz-motion.css` to `dist/`)                                                                                                                           |
| `pnpm --filter @meetstack/module-live-presentations build`              |          PASS          | Exit 0 (copies `live-presentation.css` to `dist/`)                                                                                                                     |
| `pnpm --filter @meetstack/web build`                                    |          PASS          | Exit 0, entry `index-rO2SFxSo.css` 199,536 bytes raw (`src-Bkqn8GSK.css` 23,581 B, `index-Bl1fDKRC.css` 2,415 B)                                                       |
| `node scripts/validate-docs.mjs`                                        |          PASS          | 40 EN + 40 PT-BR docs verified                                                                                                                                         |
| `node scripts/validate-i18n.mjs`                                        |          PASS          | 10 namespaces, 1,385 keys matched                                                                                                                                      |
| `node scripts/agents/validate-workflow.mjs`                             |          PASS          | All canonical checks passed                                                                                                                                            |
| Disposable Docker + OCI build + 5/5 real integration tests              |          PASS          | `meetstack-w2-cert` healthy, 5/5 PG/Redis/RustFS tests PASS, R1 auth smoke PASS                                                                                        |
| Playwright E2E (18 Wave 1 scenarios) + regression batch + visual matrix | PASS WITH RESERVATIONS | 18/18 Wave 1 PASS, 38 regression PASS (5 embedded-server specs hit local bootstrap 403), 17 screenshots / 21 checks / 0 errors / 0 overflow                            |
| 5 independent read-only Facade reviewer audits                          |          PASS          | 1 `APPROVED` (`w2-audit-sec` @ `99ea00d`) + 4 `APPROVED_WITH_RESERVATIONS` (`w2-audit-arch` @ `99ea00d`; `w2-audit-ds`, `w2-audit-ux-a11y`, `w2-audit-qa` @ `f309355`) |

## Mandatory Homologation Pending Items

- **5 embedded-server Playwright specs (local bootstrap `403` token mismatch):** `accent-color-experience.spec.ts`, `access-control-settings.spec.ts`, `appearance-3.0.spec.ts`, `settings-experience-v2.spec.ts`, and `user-quick-settings.spec.ts`. Must pass in CI / homologation before PR merge.
