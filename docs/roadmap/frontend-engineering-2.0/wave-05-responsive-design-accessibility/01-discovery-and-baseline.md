# 01 — Wave 5 Discovery & Baseline (Responsive Design & Accessibility)

- **Branch:** `refactor/frontend-responsive-accessibility`
- **Worktree:** `~/Documents/projects/github-waltenne/meetstack-wave-5-responsive-accessibility`
- **Baseline Freeze (Wave 4):** code `e9f4217` / docs `a0f9f54`
- **Standard:** WCAG 2.2 AA
- **Viewports Evaluated:** `320×568`, `390×844`, `768×1024`, `1366×768`, `1440×900`, `1920×1080`
- **Theme Families:** 6 theme families + high-contrast mode (`[data-contrast="high"]`)

## 1. Confirmed Baseline Strengths

1. **Zero horizontal overflow baseline** recorded in Wave 4/Discovery at `390px`, `1440px`, and `1920px`.
2. **Reduced motion foundations** already exist in `apps/web/src/styles/accessibility.css` (`@media (prefers-reduced-motion: reduce)` and `html[data-motion="reduced"]`), `quiz-motion.css`, `live-presentation.css`, `Confetti.tsx`, `StageView.tsx`, `StagePanel.tsx`, `RaceCanvas.tsx`, and `PixelMascotSprite.tsx`.
3. **High-contrast & text-scale tokens** exist in `apps/web/src/styles/accessibility.css` (`[data-contrast="high"]`, `[data-text-scale="sm|md|lg"]`, `[data-density="compact|comfortable|spacious"]`).
4. **Docs layout skip-link** already exists in `apps/web/src/layouts/DocumentationLayout.tsx` using `docs:skipToContent` (`pt-BR`, `en`, `es` parity).
5. **Existing `aria-live` usage** in `StudioShell.tsx`, `Toast.tsx`, `ParticipantCounter.tsx`, `LocalAvailabilityBanner.tsx`, and `SettingsPrimitives.tsx`.

## 2. Prioritized Baseline Gaps (Wave 5 Targets)

| ID             | Area                                           |  Severity  | Finding                                                                                                                                         | Remediation Target                                                                                                      |
| :------------- | :--------------------------------------------- | :--------: | :---------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| **W5-A11Y-01** | App Shell (`DashboardLayout.tsx`)              |  **High**  | Missing visible-on-focus "Skip to main content" link and `id="main-content"` / `tabIndex={-1}` on `<main>`.                                     | Add skip link reusing `docs:skipToContent` (or `common:skipToContent` with 3-locale parity) and target `#main-content`. |
| **W5-RESP-01** | App Shell Header (`Header.tsx`)                |  **High**  | Mobile menu trigger and theme toggle buttons use `h-auto w-auto p-1.5` (~28–30px), below WCAG 2.2 `44×44px` recommended touch target on mobile. | Enforce `min-h-11 min-w-11 md:min-h-0 md:min-w-0` on mobile header icon buttons.                                        |
| **W5-A11Y-02** | Breadcrumbs (`Header.tsx`)                     | **Medium** | Last breadcrumb item lacks `aria-current="page"`.                                                                                               | Add `aria-current="page"` on active breadcrumb segment.                                                                 |
| **W5-A11Y-03** | Mascot Racer 3D (`MascotRacerThreeCanvas.tsx`) |  **High**  | Does not check `prefers-reduced-motion` or `html[data-motion="reduced"]` for dynamic camera/animation intensity.                                | Honor reduced-motion preference in camera/animation loop (`reducedMotion` flag).                                        |
| **W5-A11Y-04** | Semantic Landmarks & `<h1>`                    | **Medium** | Standalone/settings routes audited in `08-responsive-accessibility-audit.md` showed missing `<h1>` under some states.                           | Ensure clear semantic `<h1>` and landmark hierarchy across shell and modules.                                           |
| **W5-PERF-01** | Wave 4 Operational Budgets                     |  **Gate**  | Entry JS raw `<= 510,000 B`, Entry CSS raw `<= 210,000 B`, Entry CSS Brotli `<= 30,000 B`.                                                      | Keep all Wave 5 changes well within Wave 4 budgets.                                                                     |

## 3. Measurable Acceptance Criteria (WCAG 2.2 AA)

1. Skip-to-main-content link present and keyboard-focusable in `DashboardLayout`, targeting `<main id="main-content" tabIndex={-1}>`.
2. Header icon controls meet `>= 44×44px` touch target size below `768px` (`min-h-11 min-w-11 md:min-h-0 md:min-w-0`).
3. Breadcrumbs expose `aria-current="page"` on the current route item.
4. `MascotRacerThreeCanvas` honors `prefers-reduced-motion: reduce` and `html[data-motion="reduced"]`.
5. No horizontal overflow introduced across `320px`, `390px`, `768px`, `1366px`, `1440px`, `1920px`.
6. All i18n keys preserve `pt-BR`, `en`, and `es` parity (`node scripts/validate-i18n.mjs` passes).
7. Wave 4 bundle budgets remain `PASS` (`pnpm build`).
8. All quality gates pass (`typecheck`, `lint`, `format:check`, `test:unit`, `docs:index`, `validate-docs`, `validate-i18n`, `validate-readme-parity`, `validate-workflow`).
9. Six independent read-only Facade audits return `PASS`.
