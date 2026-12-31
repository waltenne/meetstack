# Changelog

All notable changes to MeetStack are documented in this file following Semantic Versioning.

## [Unreleased] — Settings & Admin Experience

### Added

- **Appearance 3.0 / Theme Studio**: six theme families with light/dark variants, independent 15-color accent palette, interface density, personal-over-workspace-over-system precedence, contextual preview, reset-to-default, and persistence error retry.
- **Admin Center 4.0**: institutional visual identity, Users administration, Roles & Permission Matrix (dynamic RBAC), Module Manager 3.0 tabs, infrastructure status, data/recovery, and audit views.
- **User Quick Settings** and personal preferences integrated with the settings registry.
- **IAM Identity 2.0**: username or e-mail login, password policy and change tracking, local admin recovery (`pnpm admin:recover`), and migrations `0011_rbac_role_status_version.sql` / `0012_iam_username_and_password_changed.sql`.
- **Documentation Portal**: explicit public docs catalog generated from `docs/published/` with PT-BR/EN parity, search index, categories, and release notes.

### Changed

- **Documentation governance**: root-level temporary reports moved to `docs/archive/` or removed; canonical documentation index updated; Makefile added `infra-status`, `infra-check`, and `storage-smoke` targets that were already referenced by documentation.

## [0.10.0] - 2026-12-31

### Added

- add Socket.IO public Event Hub push, epoch-safe cache & no-cache revalidation ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- harden Audience Hub NAT scalability, cache/ETag, fail-closed RBAC & UI polish ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)
- harden Socket.IO room isolation, validate public subscribe & push inline projection ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)
- isolate Event Hub Socket.IO in dedicated /events namespace ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

### Maintenance

- implement Release Governance 3.0 for cycle/* integration branches ([#107](https://github.com/waltenne/meetstack/pull/107)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.10.0/release-notes.en.md) · [Compare v0.9.0...v0.10.0](https://github.com/waltenne/meetstack/compare/v0.9.0...v0.10.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.9.0...v0.10.0)

## [0.9.0] - 2026-12-31

### Added

- Wave 7 PR 4 — Unified Audience Hub (/e/:eventSlug) & operator QR sharing ([#105](https://github.com/waltenne/meetstack/pull/105)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.9.0/release-notes.en.md) · [Compare v0.8.0...v0.9.0](https://github.com/waltenne/meetstack/compare/v0.8.0...v0.9.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.8.0...v0.9.0)

## [0.8.0] - 2026-12-31

### Added

- Wave 7 PR 3 — Event Management UI, channels, live activity control & i18n ([#103](https://github.com/waltenne/meetstack/pull/103)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.8.0/release-notes.en.md) · [Compare v0.7.0...v0.8.0](https://github.com/waltenne/meetstack/compare/v0.7.0...v0.8.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.7.0...v0.8.0)

## [0.7.0] - 2026-12-31

### Added

- Wave 7 PR 2 — Event HTTP API, RBAC, session binding, and public projection ([#101](https://github.com/waltenne/meetstack/pull/101)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- harden 5-module session resolver, Zod bind validation, and suite-runner registration ([#101](https://github.com/waltenne/meetstack/pull/101)) — by [@waltenne](https://github.com/waltenne)
- replace control-char regex with charCodeAt check for ESLint ([#101](https://github.com/waltenne/meetstack/pull/101)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.7.0/release-notes.en.md) · [Compare v0.6.0...v0.7.0](https://github.com/waltenne/meetstack/compare/v0.6.0...v0.7.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.6.0...v0.7.0)

## [0.6.0] - 2026-12-31

### Added

- implement Wave 7 PR 1 — Event Core contracts, Drizzle migration, repositories, and service ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- enforce archived event immutability, default-channel uniqueness, and InMemory updatedAt parity ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

### Testing & Quality

- add shared InMemory & Postgres repository contract tests with parallel optimistic concurrency and register in suite-runner ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

### Dependencies

- bump ws override to &gt;=8.23.2 for high-severity advisories ([#100](https://github.com/waltenne/meetstack/pull/100)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.6.0/release-notes.en.md) · [Compare v0.5.1...v0.6.0](https://github.com/waltenne/meetstack/compare/v0.5.1...v0.6.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.5.1...v0.6.0)

## [0.5.1] - 2026-12-29

### Dependencies

- consolidate Dependabot updates (#92, #93, #94, #95, #96) ([#98](https://github.com/waltenne/meetstack/pull/98)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.5.1/release-notes.en.md) · [Compare v0.5.0...v0.5.1](https://github.com/waltenne/meetstack/compare/v0.5.0...v0.5.1) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.5.0...v0.5.1)

## [0.5.0] - 2026-12-29

### Added

- add LoadingState and ConfirmDialog canonical primitives ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- complete local certification with 18/18 E2E, pairing bypass fix, focus trap, socket revocation, and canonical report ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- session isolation, secure remote pairing, error boundaries, and route registry ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- implement data lifecycle foundation, auth bootstrap, and realtime polling guards ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- migrate 11 HTTP polling sites, add LocalAvailabilityBanner, and finalize local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- wire RaceClock, LocalAvailabilityBanner, and split Contexts ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add shell skip-link, 44px mobile header targets, aria-current breadcrumbs, and 3D reduced-motion ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add shared realtime lifecycle, event dedup, idempotency guard, and anti-flap connectivity stabilizer ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Changed

- apply global Prettier formatting across 26 legacy files ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Button, Select, and Textarea in CrmShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input across CrmShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- split shell and consolidate shared actions, dialogs and feedback ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- consolidate @meetstack/ui primitives and decompose monoliths ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input across Quiz and Word Cloud ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui usePublicOrigin and remove local duplicate ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- share quiz and word cloud controls and split large views ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- consolidate UI primitives and decompose modals/views (wave 2d) ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- reuse @meetstack/ui formatElapsedTime in StageView and RemoteControlView ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input in HostPanel and InteractionAudienceView ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input in live-raffle and live-presentations ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Select across all engagement modules ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- format Wave 0/Wave 1 files with Prettier ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- clean design tokens, isolate module CSS, and add shared UI primitives ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore theme tokens, decompose SettingsAdminPanels, unify EngagementAccess ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- apply Prettier formatting to Wave 2D files ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- dedupe ADMIN_HEADERS and retire unused DeckManager ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remediate remaining eligible buttons, extract UserActionsMenu, and pass bootstrapToken in test helpers ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Select across admin, settings, modules, and docs ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- consolidate ui primitives and decompose monoliths for wave 2d ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remove zero-consumer deprecated dialog and auth dropdown wrappers ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### UI & Experience

- add useModalFocus trap, scroll lock, and unique ARIA IDs to 4 engagement modals ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Table across settings and quiz views ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- adopt Textarea in modules and Input in apps/web ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- fix Toast 390px/aria-live, add FormField, export timer/counter, add tests ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- format ConfigurationDialog 2.0 files with prettier ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- introduce ConfigurationDialog 2.0 and migrate Sheet drawers ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- preserve module drafts and restore focus across configuration dialogs ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remediate Configuration Dialogs 2.0 audit findings ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remove outer DialogPortal wrapper from ConfirmDialog ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- enable minimum-scope remoteToken control on presentation commands and fix remaining 2 E2E specs ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- localize ConfigurationDialog loadingLabel and ModuleConfigSheet discard keys ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- localize the Word Cloud alias removal button ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- allow paired remoteToken on presentation admin snapshot, add packages src tests to tsconfig.test.json, and align 3 E2E specs with Wave 1 & Dialogs 2.0 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore pad helper used for slide index in RemoteControlView ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- fetch stage deck in RemoteControlView when admin snapshot omits deck and fix module-management-v1 availability tab selector ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- serve hostState to paired remoteToken on /presentations socket connect and add pairing boundary regression test ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- resolve all 20 tsconfig.test.json exclusions, restore NODE_ENV hygiene, and strengthen 401 auth test ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- harden sanitizeDocUrl, add visual screenshots, and record Facade/security audits ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remediate format and lint quality gates and finalize local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- remediate pairing modal a11y, remove stray vitest json, record 4/4 integration pass ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- copy module CSS to dist, harden CSS isolation guard and CI wiring, fix dark CTA contrast and panel a11y ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- resolve settings panel TS errors, add CSS regression guard, format touched files ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore baseline Criar quiz CTA in Live Quiz empty state ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore CRM header single-row layout and Quiz empty state padding parity ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore exact 24px source filters, single-line racer toolbar, and 34px quiz inputs ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore visual parity for compact tabs, Word Cloud empty state, and 390px toolbars ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- clear stale capabilities on 401/403 or fetch error ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- deduplicate settled auth bootstrap and format 7 files ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- invalidate auth bootstrap cache on login and logout ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- route Sidebar and WorkspaceHome through resolveAuthSession ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add localized contextual aria-label to table-mode delete button in RaffleShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- resolve critical button-name, label-content-name-mismatch, and light-theme eyebrow contrast ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- resolve residual label-content-name-mismatch, light contrast, settings h1, and i18n delete labels ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- restore focus on Escape in AdminSearchDialog and add targeted a11y regression tests ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- harden idempotency generation isolation, anti-flap banner timer, and quiz socket cleanup ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- clean up unused/missing imports and props from Wave 2D split ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- fix import placement and stray closing brace from Wave 2D split ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- guard optional authUser.id in UsersAdminDialogs ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Security

- enforce path containment in wave4-benchmark server to resolve CodeQL alert and extend multi-step module E2E timeout ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Maintenance

- add dedicated test typecheck, harden turbo cache inputs, and complete phase 4 validation ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- apply approved 210k CSS budget and certify global static gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add automated component governance boundary check ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add reproducible metrics script and reconcile 27 files &gt;= 1000 LOC ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- differentiate canonical, eligible, and justified occurrences in wave2d-metrics ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- avoid logging raw race titles in a11y audit script ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Performance

- add api vitest config and replace arbitrary E2E waits with deterministic assertions ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- eliminate dist test compilation, harden vitest/turbo cache, and sync CI suite runner ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- enable vitest worker reuse (isolate:false) cutting api test time by 49% and fix E2E theme assertion ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add Vite manualChunks vendor splitting and record baseline/after benchmarks ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- lazy-load i18n locales, add real-browser benchmark, and fix Three.js lifecycle cleanup ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- lazy-load MustChangePasswordGate and add fail-closed test ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

### Documentation

- import Wave 0 discovery baseline into Wave 1 branch ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- reconcile final certification evidence and freeze local candidate ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record Docker stack, smoke, SCA, and lint reconciliation ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- update local certification readiness report ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- reconcile final frozen certification docs at 93748ed ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record operational certification evidence, 5 Facade verdicts, and fix token test path ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add final certification reports 13-21 and update 12-final-readiness-report ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add final readiness report for executed Wave 2D increment ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- complete final attestation and freeze local candidate fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- finalize local freeze with 5/5 Live Quiz E2E on 939f8b2 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- persist E2E recovery and visual matrix evidence for fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- reconcile final certification reports 12-21 for fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record component inventory, duplication analysis, and adoption matrix ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- update final readiness report with e3e431e metrics and gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- update visual regression and final certification decision for 086d7a0 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add Discovery & Baseline deliverables (01-08) ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- archive wave1 E2E run log against meetstack-r1 stack ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- certify final integrations, inventory reconciliation, and gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- finalize certification evidence, 6 Facade audits, and local freeze decision ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record 5/5 healthy Docker stack, E2E login fixes, and final local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record final 4b95d5c runtime benchmark and local freeze certification ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record real Playwright runtime benchmark and NO-GO decision ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record Web OCI rebuild, security confirmation, and operational closure ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- add disposable stack campaign evidence for e9f4217 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- finalize certification GO FOR LOCAL FREEZE — REMOTE CI PENDING ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record SHA-bound benchmark, budgets, and homologation status ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- finalize certification report and evidence for 5db1981 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record baseline/candidate axe-core & responsive matrix evidence for 79b5f2c ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record discovery baseline and local certification report for b76f6e4 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- record final GO FOR LOCAL FREEZE — REMOTE CI PENDING for 7dfdc68 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)
- finalize readiness and certification report for e6d19d3 ([#97](https://github.com/waltenne/meetstack/pull/97)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.5.0/release-notes.en.md) · [Compare v0.4.1...v0.5.0](https://github.com/waltenne/meetstack/compare/v0.4.1...v0.5.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.4.1...v0.5.0)

## [0.4.1] - 2026-12-25

### Changed

- format Wave 5 gauge regression test ([#88](https://github.com/waltenne/meetstack/pull/88)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- make httpRequestsInFlight gauge decrement idempotent ([#88](https://github.com/waltenne/meetstack/pull/88)) — by [@waltenne](https://github.com/waltenne)

### Performance

- Backend Engineering 2.0 Wave 5 — Observability, Performance & Backend Certification ([#88](https://github.com/waltenne/meetstack/pull/88)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.4.1/release-notes.en.md) · [Compare v0.4.0...v0.4.1](https://github.com/waltenne/meetstack/compare/v0.4.0...v0.4.1) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.4.0...v0.4.1)

## [0.4.0] - 2026-12-25

### Added

- complete Wave 4B durable jobs, RustFS staging, leasing, lifecycle & Studio async UI ([#87](https://github.com/waltenne/meetstack/pull/87)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- guard job engine startup against transient DB errors and align CI test env vars ([#87](https://github.com/waltenne/meetstack/pull/87)) — by [@waltenne](https://github.com/waltenne)

### Performance

- Backend Engineering 2.0 Wave 4 — Storage & Background Processing ([#87](https://github.com/waltenne/meetstack/pull/87)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.4.0/release-notes.en.md) · [Compare v0.3.8...v0.4.0](https://github.com/waltenne/meetstack/compare/v0.3.8...v0.4.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.8...v0.4.0)

## [0.3.8] - 2026-12-25

### Fixed

- strip Socket.IO connectionStateRecovery pid/offset before strict Zod auth parsing ([#84](https://github.com/waltenne/meetstack/pull/84)) — by [@waltenne](https://github.com/waltenne)
- reconcile Wave 3B tests, Redis partial-reconciliation test, and Wave 3 docs ([#84](https://github.com/waltenne/meetstack/pull/84)) — by [@waltenne](https://github.com/waltenne)
- Wave 3B closure — isolate Redis overflow namespaces, add real PG16 RBAC optimistic locking tests & format ([#84](https://github.com/waltenne/meetstack/pull/84)) — by [@waltenne](https://github.com/waltenne)

### Performance

- Backend Engineering 2.0 Wave 3 — Socket.IO recovery, Word Cloud sync, RBAC locking, Redis resilience & metrics ([#84](https://github.com/waltenne/meetstack/pull/84)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.8/release-notes.en.md) · [Compare v0.3.7...v0.3.8](https://github.com/waltenne/meetstack/compare/v0.3.7...v0.3.8) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.7...v0.3.8)

## [0.3.7] - 2026-12-25

### Fixed

- read MEETSTACK_TEST_DATABASE_URL/REDIS_URL in Wave 2 integration test and format files ([#82](https://github.com/waltenne/meetstack/pull/82)) — by [@waltenne](https://github.com/waltenne)
- remediate independent audit findings (roles_slug_key, getOrSet single-flight, localSet cleanup, /metrics cache stats) ([#82](https://github.com/waltenne/meetstack/pull/82)) — by [@waltenne](https://github.com/waltenne)

### Performance

- Backend Engineering 2.0 Wave 2 — indexing, N+1 fixes, 23505 consolidation, Redis Cache 2.0 & observability ([#82](https://github.com/waltenne/meetstack/pull/82)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.7/release-notes.en.md) · [Compare v0.3.6...v0.3.7](https://github.com/waltenne/meetstack/compare/v0.3.6...v0.3.7) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.6...v0.3.7)

## [0.3.6] - 2026-12-25

### Fixed

- map SessionCodeConflictError to PresentationCodeCollisionError in PostgresPresentationRepository ([#81](https://github.com/waltenne/meetstack/pull/81)) — by [@waltenne](https://github.com/waltenne)
- map SessionCodeConflictError to RaffleCodeCollisionError in PostgresRaffleRepository ([#81](https://github.com/waltenne/meetstack/pull/81)) — by [@waltenne](https://github.com/waltenne)

### Performance

- implement Backend Engineering 2.0 optimizations, sessions_code_unique fix, and hardening ([#81](https://github.com/waltenne/meetstack/pull/81)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.6/release-notes.en.md) · [Compare v0.3.5...v0.3.6](https://github.com/waltenne/meetstack/compare/v0.3.5...v0.3.6) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.5...v0.3.6)

## [0.3.5] - 2026-12-24

### Maintenance

- read release payload directly on idempotent publish ([#79](https://github.com/waltenne/meetstack/pull/79)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.5/release-notes.en.md) · [Compare v0.3.4...v0.3.5](https://github.com/waltenne/meetstack/compare/v0.3.4...v0.3.5) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.4...v0.3.5)

## [0.3.4] - 2026-12-24

### Maintenance

- gate only the release at the current commit ([#78](https://github.com/waltenne/meetstack/pull/78)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.4/release-notes.en.md) · [Compare v0.3.3...v0.3.4](https://github.com/waltenne/meetstack/compare/v0.3.3...v0.3.4) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.3...v0.3.4)

## [0.3.3] - 2026-12-24

### Maintenance

- remove unused pnpm cache from dependency-audit job ([#77](https://github.com/waltenne/meetstack/pull/77)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.3/release-notes.en.md) · [Compare v0.3.2...v0.3.3](https://github.com/waltenne/meetstack/compare/v0.3.2...v0.3.3) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.2...v0.3.3)

## [0.3.2] - 2026-12-24

### Maintenance

- build workspace dist dependencies before suite runner and db:migrate ([#76](https://github.com/waltenne/meetstack/pull/76)) — by [@waltenne](https://github.com/waltenne)
- checkpoint phase 2A testing and CI restructuring ([#76](https://github.com/waltenne/meetstack/pull/76)) — by [@waltenne](https://github.com/waltenne)
- complete phase 2B suite separation, Build Once, DAST and E2E isolation ([#76](https://github.com/waltenne/meetstack/pull/76)) — by [@waltenne](https://github.com/waltenne)
- stabilize stage keydown listener and finalize CI test runners ([#76](https://github.com/waltenne/meetstack/pull/76)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.2/release-notes.en.md) · [Compare v0.3.1...v0.3.2](https://github.com/waltenne/meetstack/compare/v0.3.1...v0.3.2) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.1...v0.3.2)

## [0.3.1] - 2026-12-24

### Maintenance

- optimize API/Web Docker images and fix Alpine LibreOffice UNO runtime ([#74](https://github.com/waltenne/meetstack/pull/74)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.1/release-notes.en.md) · [Compare v0.3.0...v0.3.1](https://github.com/waltenne/meetstack/compare/v0.3.0...v0.3.1) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.3.0...v0.3.1)

## [0.3.0] - 2026-12-24

### Added

- native Slidev integration, Universal QR Entry N+1, and Audience Welcome Screen 3.0 ([#69](https://github.com/waltenne/meetstack/pull/69)) — by [@waltenne](https://github.com/waltenne)

### Fixed

- persist returnToQrEntry in session schema and update v0.3.0 readiness docs ([#69](https://github.com/waltenne/meetstack/pull/69)) — by [@waltenne](https://github.com/waltenne)
- remediate CodeQL HTML/ReDoS alerts and document quickstart db:migrate ([#69](https://github.com/waltenne/meetstack/pull/69)) — by [@waltenne](https://github.com/waltenne)
- resolve MEDIUM-02 jumpToSlide virtual QR offset and MEDIUM-03 missing dist 400 status ([#69](https://github.com/waltenne/meetstack/pull/69)) — by [@waltenne](https://github.com/waltenne)

### Documentation

- sync generated search index for quickstart db:migrate update ([#69](https://github.com/waltenne/meetstack/pull/69)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.3.0/release-notes.en.md) · [Compare v0.2.9...v0.3.0](https://github.com/waltenne/meetstack/compare/v0.2.9...v0.3.0) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.9...v0.3.0)

## [0.2.10] - 2026-12-24

### Security

- resolve ZIP traversal, SSRF, and Slidev runtime isolation ([#64](https://github.com/waltenne/meetstack/pull/64)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.2.10/release-notes.en.md) · [Compare v0.2.9...v0.2.10](https://github.com/waltenne/meetstack/compare/v0.2.9...v0.2.10) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.9...v0.2.10)

## [0.2.9] - 2026-12-21

### Security

- bump the production-dependencies group with 15 updates ([#59](https://github.com/waltenne/meetstack/pull/59)) — by [@dependabot[bot]](https://github.com/apps/dependabot)

[Full release notes](docs/releases/v0.2.9/release-notes.en.md) · [Compare v0.2.8...v0.2.9](https://github.com/waltenne/meetstack/compare/v0.2.8...v0.2.9) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.8...v0.2.9)

## [0.2.8] - 2026-12-18

### UI & Experience

- focus CreateResourceDialog input synchronously on open ([#57](https://github.com/waltenne/meetstack/pull/57)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.2.8/release-notes.en.md) · [Compare v0.2.7...v0.2.8](https://github.com/waltenne/meetstack/compare/v0.2.7...v0.2.8) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.7...v0.2.8)

## [0.2.7] - 2026-12-18

### Fixed

- API HTTP access logs now redact the capability segment from Slidev runtime URLs (`/runtime/[REDACTED]/...`). ([#56](https://github.com/waltenne/meetstack/pull/56)) — by [@waltenne](https://github.com/waltenne)

### Known Limitations

- Capability expiration and rotation (Options 2/3 in #52) remain open for maintainer decision on studio session deck copying. ([#56](https://github.com/waltenne/meetstack/pull/56)) — by [@waltenne](https://github.com/waltenne)

[Full release notes](docs/releases/v0.2.7/release-notes.en.md) · [Compare v0.2.6...v0.2.7](https://github.com/waltenne/meetstack/compare/v0.2.6...v0.2.7) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.6...v0.2.7)

## [0.2.6] - 2026-12-18

### Maintenance

- Updates the optional `cloudflared` tunnel image to `2026.12.2`, removing the HIGH CVEs of reservation R-A, and runs the PostgreSQL and S3 integration tests in CI, which were previously skipped. ([#53](https://github.com/waltenne/meetstack/pull/53)) — by [@rdenadai](https://github.com/rdenadai)

### Known Limitations

- The 500-participant capacity test is still not homologated. ([#53](https://github.com/waltenne/meetstack/pull/53)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.6/release-notes.en.md) · [Compare v0.2.5...v0.2.6](https://github.com/waltenne/meetstack/compare/v0.2.5...v0.2.6) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.5...v0.2.6)

## [0.2.5] - 2026-12-17

### Performance

- Shrinks the initial web bundle from 3.9 MB to 980 KB by loading modules, three.js and mermaid on demand. ([#44](https://github.com/waltenne/meetstack/pull/44)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.5/release-notes.en.md) · [Compare v0.2.4...v0.2.5](https://github.com/waltenne/meetstack/compare/v0.2.4...v0.2.5) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.4...v0.2.5)

## [0.2.4] - 2026-12-17

### Fixed

- Isolates the Slidev runtime: allowed file types on import, sandbox CSP on every served file, and runtime access only through a capability URL, so the audience cannot see future slides. ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

### Breaking Changes

- The Slidev runtime now uses `/runtime/&lt;capability&gt;/...`. Slidev decks imported before this change must be re-imported. Bundles with files outside the allowlist are rejected (`SLIDEV_FILE_TYPE_NOT_ALLOWED`). ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

### Migrations

- None (re-import existing Slidev decks). ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

### Known Limitations

- The capability does not expire (revoke by deleting and re-importing the deck) and appears in HTTP access logs. ([#43](https://github.com/waltenne/meetstack/pull/43)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.4/release-notes.en.md) · [Compare v0.2.3...v0.2.4](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.3...v0.2.4)

## [0.2.3] - 2026-12-17

### Fixed

- Hardens realtime security: Mascot Racer selection requires the participant token, host socket actions are verified, audience socket events are rate limited, the next slide title is no longer sent to the audience, and the icebreaker bot works again. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

### Breaking Changes

- The Mascot Racer selection route now requires `Authorization: Bearer &lt;participantToken&gt;` (returned by join). Tabs opened before the upgrade must rejoin; in sessions with registration already closed, those participants get the timeout auto-selection. `PresentationPublicState` no longer has `nextSlideTitle`. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

### Migrations

- None. Persisted participants without a token hash get 403 on selection instead of crashing. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

### Known Limitations

- The Mascot Racer session host token is still persisted in clear (the raffle protocol needs it). Socket poll votes are still deduplicated by the client `cid`, now rate limited. The quiz stage screen still connects as an anonymous `screen`. ([#42](https://github.com/waltenne/meetstack/pull/42)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.3/release-notes.en.md) · [Compare v0.2.2...v0.2.3](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.2...v0.2.3)

## [0.2.2] - 2026-12-17

### Security

- Fixes CRM mutations blocked by CSRF, API errors returned as 500, ports published by the production Compose override, login rate limit shared by every client behind the proxy, and the rate limiter denying all new keys when full. ([#41](https://github.com/waltenne/meetstack/pull/41)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.2/release-notes.en.md) · [Compare v0.2.1...v0.2.2](https://github.com/waltenne/meetstack/compare/v0.2.1...v0.2.2) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.1...v0.2.2)

## [0.2.1] - 2026-12-17

### Fixed

- Fixes partial race and presentation edits resetting settings to defaults, joining a new Mascot Racer round, importing CSV files exported by the CRM, and validation of session codes with surrounding spaces. ([#39](https://github.com/waltenne/meetstack/pull/39)) — by [@rdenadai](https://github.com/rdenadai)

[Full release notes](docs/releases/v0.2.1/release-notes.en.md) · [Compare v0.2.0...v0.2.1](https://github.com/waltenne/meetstack/compare/v0.2.0...v0.2.1) · [GitHub comparison](https://github.com/waltenne/meetstack/compare/v0.2.0...v0.2.1)

## [0.2.0] - 2026-12-15 — Foundation & Hardening

### Added

- **Identity, Authentication & RBAC (`@meetstack/core`, `@meetstack/api`, `@meetstack/web`)**: Bootstrap admin flow (`MEETSTACK_BOOTSTRAP_TOKEN`), scrypt password hashing, HTTP-only `__Host-meetstack_session` / `meetstack_session` cookies, CSRF Origin + `x-csrf-token` enforcement, role-based access control (migrations `0009_iam_identity.sql`, `0010_rbac_permissions.sql`), last-admin concurrency protection, and `scripts/admin-recover.mjs`.
- **Atomic Persistence & Recovery Bundle v2.0.0**: `AtomicJsonStore` with temp-file + `fsync` + atomic rename + restrictive permissions across all 7 durable JSON stores, coordinated `scripts/backup.ts`, `scripts/backup-verify.ts`, `scripts/restore.ts`, and `scripts/migrate-local-state.ts`.
- **R1–R5 Validation & Soak Harnesses**: Isolated Compose profiles (`infra/docker-compose.*.yml`), `scripts/r2-e2e.mjs` (81-test A/B campaign runner), `scripts/r5/run-soak-120m.mjs`, and `e2e/real-integration/` suites.

### Changed

- **Compose Consolidation**: Moved root `docker-compose.yml` to `infra/docker-compose.yml` alongside `dev`, `prod`, `validation`, and `r5` profiles.
- **Realtime & Rate-Limiting Hardening**: `CriticalRateLimiter` (`10,000` capacity, `429 + Retry-After`), `@fastify/rate-limit` (`1200/min`), and strict `TRUST_PROXY` validation.

### Fixed

- **CI/CD Hygiene**: Resolved 5 `actionlint`/ShellCheck warnings in `.github/workflows/ci-reusable.yml` and `.github/workflows/security.yml`.
- **E2E & Module Stability**: Resolved Live Presentations, Live Raffle, Live Quiz, Word Cloud, and Mascot Racer persistence/auth/i18n regressions across Campaigns A & B (81/81).

### Security

- **Container & Supply Chain**: `meetstack-r6-api:0.2.0-rc` and `meetstack-r6-web:0.2.0-rc` scanned with Trivy `0.77.0` (0 CVEs, 0 secrets); CycloneDX & SPDX SBOMs generated.

### Upgrade Notes

- **v0.1.2 → v0.2.0**: Requires a maintenance window. Create a pre-upgrade backup, run `scripts/migrate-local-state.ts` before removing legacy containers, apply Drizzle migrations (`0009`–`0010`), and run IAM bootstrap if upgrading from a pre-IAM instance.

## [0.1.2] - 2026-12-09 — TypeScript 6, Node.js 26 Active LTS & Governance Hardening

### Changed

- **Node.js 26 Active LTS Migration (#20):** Upgraded `apps/api/Dockerfile` and `apps/web/Dockerfile` to `node:26-alpine` with pinned `pnpm@10.34.9` (replacing removed `corepack`), updated `@types/node` to `26.6.11`, aligned all CI/Security/Release/Demo workflows to `node-version: 26`, and added `.nvmrc` and `engines` policy.
- **Frontend & Compiler Migration (#19):** Upgraded `lucide-react` to `1.88.0` across all UI consumers and migrated the monorepo compiler to `typescript` `6.0.3`, replacing `node:crypto` `randomUUID` calls in shared packages (`@meetstack/realtime`, `@meetstack/module-crm`) with `globalThis.crypto.randomUUID()`.
- **Dependabot & CI/CD Governance (#17, #21):** Upgraded GitHub Actions (`actions/setup-node` v7.2.0, `docker/build-push-action` v7.4.0, `aquasecurity/trivy-action` 0.36.0, `github/codeql-action` v4.39.5), enforced 100% SHA pinning across all 5 workflows, hardened `detect-changes` fast-path and Trivy SARIF upload, and configured grouped `github-actions` updates and Node LTS constraints in `.github/dependabot.yml`.

## [0.1.1] - 2026-12-09 — Dependency Consolidation & Security Remediation

### Fixed

- **Production & Development Dependencies (#18):** Consolidated 13 production dependency updates (`ioredis`, `@fastify/helmet`, `i18next`, `tailwind-merge`, `@aws-sdk/*`, `@radix-ui/*`, `mermaid`) and 7 development dependency updates (`@playwright/test`, `eslint`, `prettier`, `typescript-eslint`, `@types/react`, `autoprefixer`, `postcss`), removing the obsolete `@ts-expect-error` in `PresentationCreateModal.tsx`.
- **Security Hardening:** Unified `vitest` to `^4.1.12` across all workspace projects and applied upper-bounded `pnpm.overrides` (`ws`, `engine.io`, `cross-spawn`, `minimatch`), reducing full-repo audit findings from 10 to 1 (**0 CRITICAL, 0 HIGH, 0 LOW**, and **0 production vulnerabilities**).

## [0.1.0] - 2026-12-08 — Live Engagement Foundation

### Added

- **Live Presentations (`@meetstack/module-live-presentations`)**: Native, Slidev, and imported (PDF/PPTX/Google Slides/Canva) decks, offline-capable Stage View, Audience View, Remote Control with private speaker notes, Live Q&A, polls, reactions, links, and reconnect recovery.
- **Live Draw (`@meetstack/module-live-raffle`)**: CSPRNG (`node:crypto.randomInt`) draws, deferred reveal, local QR join, and round history.
- **Live Quiz (`@meetstack/module-live-interactions`)**: Competitive quizzes, authoritative server timers, speed/fixed scoring, live leaderboard, and 3D cinematic podium.
- **Word Cloud (`@meetstack/module-live-interactions`)**: Real-time normalization, moderation, and 4 visualizations (Classic, Bubble, Animated Bar, Ranking).
- **Mascot Racer (`@meetstack/module-mascot-racer`)**: Gamified race draws powered by Three.js with 6 themes, custom PNG/WebP mascots, peloton scaling (5–500 participants), and authoritative winner selection.
- **Module Management & Feature Flags**: Runtime availability modes (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`), workspace overrides, kill switch, audit history, and rollback.
- **Settings Experience 2.0**: Scoped User/Workspace/System/Runtime settings, light/dark/system themes, density, accessibility, i18n (`pt-BR`/`en`), Infrastructure Center, and Audit log.
- **Local-First Hybrid Infrastructure**: Independent `DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE`, and `TUNNEL_MODE` profiles with PostgreSQL 16 (Drizzle ORM), Redis 7, RustFS (S3-compatible), Cloudflare Tunnel, and automated backup/verify/restore scripts.
- **Event CRM (`@meetstack/module-crm`)**: Beta module included behind feature flag (`DISABLED` by default in `v0.1.0`).
