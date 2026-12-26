# 00 — Wave 2D Execution Plan

## Scope & Objective

Wave 2D (**Cross-Module Component Standardization, Reuse & Modularization**) transforms the Design System foundation established in Wave 2 into an actively adopted, modular, and maintainable frontend architecture across all MeetStack domains — without performing a full redesign and without anticipating Wave 3 (polling, state sync, cache, or data lifecycle).

## Dependency & Branch Lineage

- **Wave 1 frozen candidate:** `fix/frontend-session-isolation-shell` (`b0f3141415c2901db1e242f66e4c77620dcf84f2`)
- **Wave 2 frozen candidate (base branch):** `refactor/frontend-design-system-engineering`
  - **Base SHA (docs-reconciled HEAD):** `b85c1c31085a8ed1c96c465cb5f41a160ffdd99b`
  - **Certified Code & OCI SHA:** `f309355fb4f78ddc5138e0a0b17fcce0f46d0bd9`
  - **Frozen Certification SHA:** `93748edd44bdf9ae1fac2f3c8fb818ed508e62ea`
  - **Status:** `LOCAL GO WITH RESERVATIONS — FROZEN CANDIDATE`
- **Wave 2D branch:** `refactor/frontend-component-modularization`
- **Isolated worktree:** `~/Documents/projects/github-waltenne/meetstack-wave-2d-component-modularization`
- **Exclusive diff auditability:** `git diff b85c1c31085a8ed1c96c465cb5f41a160ffdd99b..HEAD`

## Baseline Metrics (at `b85c1c31085a8ed1c96c465cb5f41a160ffdd99b`)

| Domain                           | TS/TSX Files (excl. tests) | Implementation LOC |   CSS LOC |
| :------------------------------- | -------------------------: | -----------------: | --------: |
| `apps/web/src`                   |                         90 |             26,638 |       871 |
| `packages/ui/src`                |                         35 |              4,014 |         0 |
| `modules/crm/src`                |                          6 |              3,793 |         0 |
| `modules/live-interactions/src`  |                         54 |             26,039 |       169 |
| `modules/live-presentations/src` |                         33 |             15,811 |     1,735 |
| `modules/live-raffle/src`        |                         21 |              5,913 |         0 |
| `modules/mascot-racer/src`       |                         17 |              8,132 |         0 |
| **Total**                        |                    **256** |         **90,340** | **2,775** |

- **Test LOC (frontend):** 6,507
- **Files >= 500 LOC (excl. tests):** 52
- **Files >= 1,000 LOC (excl. tests):** 27 (22 `.tsx` components + 5 `.ts` services/clients)
- **Entry CSS baseline (Wave 2):** `199,536 bytes raw` (budget `<= 210,000 bytes raw`, 0 `hsl(undefined)`, 6 theme families × 12 Light/Dark blocks)

## Incorporated Wave 2 Pending Items

1. `@meetstack/ui` adoption residuals: `Select`, `Table`, `Toast`, `EmptyState`, `Skeleton`, `StatusBadge`, `Progress`, `Separator`, `ParticipantCounter`, `PresentationTimer`.
2. `@meetstack/ui` a11y & responsive residuals:
   - `Toast.tsx`: `ToastContainer` 390px viewport clipping and `warning` `role="alert"` vs `aria-live="polite"` mismatch.
   - Hand-rolled engagement modals (`AlertDialog`, `Sheet`, `CreateResourceDialog`, `ShareSessionDialog`): focus trap, focus restoration, scroll lock, and unique IDs.
   - Custom-accent dark `--color-button-text` contrast edge case.
   - DOM-interaction tests for `@meetstack/ui` primitives and compositions.
3. Reconcile the 5 embedded-server Playwright specs blocked by `bootstrapAdminSession` `403` token mismatch in Wave 2 (`accent-color-experience.spec.ts`, `access-control-settings.spec.ts`, `appearance-3.0.spec.ts`, `settings-experience-v2.spec.ts`, `user-quick-settings.spec.ts`).

## Execution Phases

1. **Phase 1 — Discovery & Adoption Matrix:** 5 parallel read-only Facade agents (`w2d-disc-web`, `w2d-disc-ui`, `w2d-disc-pres`, `w2d-disc-inter`, `w2d-disc-other`) → Inventory, Duplication Analysis, Adoption Matrix, Canonical Registry, Ownership & Boundaries.
2. **Phase 2 — Harden `packages/ui`:** Remediate Wave 2 residuals, export `ParticipantCounter` & `PresentationTimer`, add `FormField`, add DOM-interaction tests.
3. **Phase 3 — Progressive Domain Migrations & Monolith Decomposition:** Local commits per domain (`apps/web`, `crm`, `live-presentations`, `live-interactions`, `live-raffle`, `mascot-racer`).
4. **Phase 4 — Safe Dead Code & Duplicate CSS Cleanup:** Retire zero-consumer legacy components (`DeckManager`, `AccentColorDialog`, `AppearancePreferencesDialog`, local `usePublicOrigin`) and orphan CSS.
5. **Phase 5 — Reconcile 5 Playwright 403 Specs, Quality Gates & Visual Certification:** Full local validation across 4 resolutions × Light/Dark + OCI + integration tests.
6. **Phase 6 — Component Governance, Final Docs & 6 Independent Facade Audits.**

## Permanent Restrictions

- No `git push`, no PR, no merge to `main`, no release/tag/OCI push.
- No edits to frozen Wave 1/2 branches or `docs/roadmap-2027`.
- No full redesign; preserve green visual identity, themes, Theme Studio, i18n, local-first, RBAC, and session security.
- Do not start Wave 3.
