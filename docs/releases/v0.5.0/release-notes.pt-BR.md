---
id: release-notes-v0.5.0
title: "Release Notes — v0.5.0"
description: "Notas de versão da v0.5.0 — release estável."
category: whats-new
order: 1
locale: pt-BR
slug: release-notes-v0.5.0
keywords: ["release-notes-v0.5.0", "meetstack", "v0.5.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.5.0
lastUpdated: 2026-12-29
sourcePath: docs/published/pt-BR/release-notes-v0.5.0.md
visibility: public
releaseVersion: 0.5.0
releaseType: stable
---

# Notas de Versão — v0.5.0

- **Versão:** `v0.5.0`
- **Data:** 2026-12-29
- **Tipo:** release estável
- **Versão anterior:** `v0.4.1`
- **Comparação:** [v0.4.1...v0.5.0](https://github.com/waltenne/meetstack/compare/v0.4.1...v0.5.0)
- **GitHub Release:** [v0.5.0](https://github.com/waltenne/meetstack/releases/tag/v0.5.0)

## Visão geral

Esta release estável inclui 8 funcionalidades, 43 melhorias, 29 correções.

## Novas funcionalidades

- add LoadingState and ConfirmDialog canonical primitives ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- complete local certification with 18/18 E2E, pairing bypass fix, focus trap, socket revocation, and canonical report ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- session isolation, secure remote pairing, error boundaries, and route registry ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- implement data lifecycle foundation, auth bootstrap, and realtime polling guards ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- migrate 11 HTTP polling sites, add LocalAvailabilityBanner, and finalize local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- wire RaceClock, LocalAvailabilityBanner, and split Contexts ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add shell skip-link, 44px mobile header targets, aria-current breadcrumbs, and 3D reduced-motion ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add shared realtime lifecycle, event dedup, idempotency guard, and anti-flap connectivity stabilizer ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Melhorias

- apply global Prettier formatting across 26 legacy files ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Button, Select, and Textarea in CrmShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input across CrmShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- split shell and consolidate shared actions, dialogs and feedback ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- consolidate @meetstack/ui primitives and decompose monoliths ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input across Quiz and Word Cloud ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui usePublicOrigin and remove local duplicate ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- share quiz and word cloud controls and split large views ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- consolidate UI primitives and decompose modals/views (wave 2d) ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- reuse @meetstack/ui formatElapsedTime in StageView and RemoteControlView ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input in HostPanel and InteractionAudienceView ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Input in live-raffle and live-presentations ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Select across all engagement modules ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- format Wave 0/Wave 1 files with Prettier ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- clean design tokens, isolate module CSS, and add shared UI primitives ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore theme tokens, decompose SettingsAdminPanels, unify EngagementAccess ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- apply Prettier formatting to Wave 2D files ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- dedupe ADMIN_HEADERS and retire unused DeckManager ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remediate remaining eligible buttons, extract UserActionsMenu, and pass bootstrapToken in test helpers ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Select across admin, settings, modules, and docs ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- consolidate ui primitives and decompose monoliths for wave 2d ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remove zero-consumer deprecated dialog and auth dropdown wrappers ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Interface e experiência

- add useModalFocus trap, scroll lock, and unique ARIA IDs to 4 engagement modals ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt @meetstack/ui Table across settings and quiz views ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- adopt Textarea in modules and Input in apps/web ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- fix Toast 390px/aria-live, add FormField, export timer/counter, add tests ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- format ConfigurationDialog 2.0 files with prettier ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- introduce ConfigurationDialog 2.0 and migrate Sheet drawers ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- preserve module drafts and restore focus across configuration dialogs ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remediate Configuration Dialogs 2.0 audit findings ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remove outer DialogPortal wrapper from ConfirmDialog ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Correções de bugs

- enable minimum-scope remoteToken control on presentation commands and fix remaining 2 E2E specs ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- localize ConfigurationDialog loadingLabel and ModuleConfigSheet discard keys ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- localize the Word Cloud alias removal button ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- allow paired remoteToken on presentation admin snapshot, add packages src tests to tsconfig.test.json, and align 3 E2E specs with Wave 1 & Dialogs 2.0 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore pad helper used for slide index in RemoteControlView ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- fetch stage deck in RemoteControlView when admin snapshot omits deck and fix module-management-v1 availability tab selector ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- serve hostState to paired remoteToken on /presentations socket connect and add pairing boundary regression test ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- resolve all 20 tsconfig.test.json exclusions, restore NODE_ENV hygiene, and strengthen 401 auth test ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- harden sanitizeDocUrl, add visual screenshots, and record Facade/security audits ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remediate format and lint quality gates and finalize local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- remediate pairing modal a11y, remove stray vitest json, record 4/4 integration pass ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- copy module CSS to dist, harden CSS isolation guard and CI wiring, fix dark CTA contrast and panel a11y ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- resolve settings panel TS errors, add CSS regression guard, format touched files ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore baseline Criar quiz CTA in Live Quiz empty state ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore CRM header single-row layout and Quiz empty state padding parity ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore exact 24px source filters, single-line racer toolbar, and 34px quiz inputs ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore visual parity for compact tabs, Word Cloud empty state, and 390px toolbars ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- clear stale capabilities on 401/403 or fetch error ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- deduplicate settled auth bootstrap and format 7 files ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- invalidate auth bootstrap cache on login and logout ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- route Sidebar and WorkspaceHome through resolveAuthSession ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add localized contextual aria-label to table-mode delete button in RaffleShell ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- resolve critical button-name, label-content-name-mismatch, and light-theme eyebrow contrast ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- resolve residual label-content-name-mismatch, light contrast, settings h1, and i18n delete labels ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- restore focus on Escape in AdminSearchDialog and add targeted a11y regression tests ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- harden idempotency generation isolation, anti-flap banner timer, and quiz socket cleanup ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- clean up unused/missing imports and props from Wave 2D split ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- fix import placement and stray closing brace from Wave 2D split ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- guard optional authUser.id in UsersAdminDialogs ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Correções de segurança

- enforce path containment in wave4-benchmark server to resolve CodeQL alert and extend multi-step module E2E timeout ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Manutenção

- add dedicated test typecheck, harden turbo cache inputs, and complete phase 4 validation ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- apply approved 210k CSS budget and certify global static gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add automated component governance boundary check ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add reproducible metrics script and reconcile 27 files &gt;= 1000 LOC ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- differentiate canonical, eligible, and justified occurrences in wave2d-metrics ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- avoid logging raw race titles in a11y audit script ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Melhorias de desempenho

- add api vitest config and replace arbitrary E2E waits with deterministic assertions ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- eliminate dist test compilation, harden vitest/turbo cache, and sync CI suite runner ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- enable vitest worker reuse (isolate:false) cutting api test time by 49% and fix E2E theme assertion ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add Vite manualChunks vendor splitting and record baseline/after benchmarks ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- lazy-load i18n locales, add real-browser benchmark, and fix Three.js lifecycle cleanup ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- lazy-load MustChangePasswordGate and add fail-closed test ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Documentação

- import Wave 0 discovery baseline into Wave 1 branch ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- reconcile final certification evidence and freeze local candidate ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record Docker stack, smoke, SCA, and lint reconciliation ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- update local certification readiness report ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- reconcile final frozen certification docs at 93748ed ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record operational certification evidence, 5 Facade verdicts, and fix token test path ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add final certification reports 13-21 and update 12-final-readiness-report ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add final readiness report for executed Wave 2D increment ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- complete final attestation and freeze local candidate fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- finalize local freeze with 5/5 Live Quiz E2E on 939f8b2 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- persist E2E recovery and visual matrix evidence for fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- reconcile final certification reports 12-21 for fa84eb6 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record component inventory, duplication analysis, and adoption matrix ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- update final readiness report with e3e431e metrics and gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- update visual regression and final certification decision for 086d7a0 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add Discovery & Baseline deliverables (01-08) ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- archive wave1 E2E run log against meetstack-r1 stack ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- certify final integrations, inventory reconciliation, and gates ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- finalize certification evidence, 6 Facade audits, and local freeze decision ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record 5/5 healthy Docker stack, E2E login fixes, and final local freeze ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record final 4b95d5c runtime benchmark and local freeze certification ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record real Playwright runtime benchmark and NO-GO decision ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record Web OCI rebuild, security confirmation, and operational closure ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- add disposable stack campaign evidence for e9f4217 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- finalize certification GO FOR LOCAL FREEZE — REMOTE CI PENDING ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record SHA-bound benchmark, budgets, and homologation status ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- finalize certification report and evidence for 5db1981 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record baseline/candidate axe-core & responsive matrix evidence for 79b5f2c ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record discovery baseline and local certification report for b76f6e4 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- record final GO FOR LOCAL FREEZE — REMOTE CI PENDING for 7dfdc68 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)
- finalize readiness and certification report for e6d19d3 ([#97](https://github.com/waltenne/meetstack/pull/97)) — por [@waltenne](https://github.com/waltenne)

## Contribuidores

- [@waltenne](https://github.com/waltenne) — PR [#97](https://github.com/waltenne/meetstack/pull/97) · commits: `00b64f8`, `01e3050`, `042e202`, `086d7a0`, `0d8e233`

## Changelog completo

- [Changelog](https://github.com/waltenne/meetstack/blob/main/CHANGELOG.md)
- [Comparar alterações](https://github.com/waltenne/meetstack/compare/v0.4.1...v0.5.0)
- [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.5.0)
