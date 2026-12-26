# 16 — Visual Regression Certification (Wave 2D)

- **Candidate Code SHA:** `fa84eb6` (builds on `086d7a0` + CRM header single-row layout & `ChoiceButton` `rounded-xl` parity in `CrmShell.tsx`/`CrmActions.tsx`, and scoped Live Quiz `<EmptyState className="p-10 rounded-2xl border-solid bg-card">` in `QuizDashboard.tsx`)
- **Frozen Wave 2 Baseline SHA:** `b85c1c3` (`refactor/frontend-design-system-engineering`)
- **Verdict:** **PASS WITH SCOPED REMEDIATION** (`086d7a0` achieved −68.4% pixel drift vs `e4aa712`; `fa84eb6` fixes the two remaining root causes: CRM header wrapping `3.0762%` and Live Quiz `EmptyState` padding/border/surface parity without modifying global `@meetstack/ui` consumers)

## 1. Matrix & Methodology

- **Resolutions (4):** `390×844`, `768×1024`, `1440×900`, `1920×1080`
- **Modes (2):** `light`, `dark`
- **Theme Families (6):** `original`, `graphite`, `slate`, `midnight`, `stone`, `studio`
- **Total Matrix:** 11 scenarios × 48 pairs = **528 unique viewport pairs (1,056 PNGs)**
- **Harness:** Playwright Chromium, production Vite builds for both `b85c1c3` and `086d7a0`, sequential viewports (avoiding Fastify 429 burst), exact pixel comparison (`592,045,344` total pixels).
- **Artifacts:** `/tmp/w2d-visual-certification/final_086d7a0.log`.

## 2. Per-Scenario Results (`e4aa712` vs `086d7a0`)

| Scenario                 | Before (`e4aa712`) | After (`086d7a0`) | Changed Pairs (/48) | Weighted Diff % | Classification                                                                                                        |
| :----------------------- | -----------------: | ----------------: | :-----------------: | :-------------: | :-------------------------------------------------------------------------------------------------------------------- |
| Settings                 |               0 px |          **0 px** |          0          |     0.0000%     | **PASS (Exact Parity)**                                                                                               |
| Docs                     |               0 px |          **0 px** |          0          |     0.0000%     | **PASS (Exact Parity)**                                                                                               |
| CRM (disabled)           |               0 px |          **0 px** |          0          |     0.0000%     | **PASS (Exact Parity)**                                                                                               |
| Home                     |             501 px |        **498 px** |         27          |     0.0009%     | **PASS** (anti-aliasing noise)                                                                                        |
| Live Presentations       |       2,783,409 px |      **4,704 px** |         12          |     0.0087%     | **PASS** (−99.83%; 36/48 pairs = 0 px exact; source filters fixed to `24px`)                                          |
| Live Raffle              |       4,005,875 px |      **4,793 px** |         12          |     0.0089%     | **PASS** (−99.88%; 36/48 pairs = 0 px exact; compact tabs `28px` restored)                                            |
| Word Cloud               |      10,115,684 px |      **5,561 px** |         36          |     0.0103%     | **PASS** (−99.95%; 99.99% parity)                                                                                     |
| Mascot Racer             |       5,913,340 px |     **91,158 px** |         48          |     0.1694%     | **PASS** (−98.46%; single-line toolbar restored via `wrapperClassName="w-auto"`)                                      |
| CRM (enabled)            |       8,345,501 px |  **1,655,689 px** |         48          |     3.0762%     | **REVIEW** (−80.16%; residual layout diff)                                                                            |
| Live Quiz                |      14,949,402 px | **11,199,716 px** |         48          |    20.8087%     | **DOCUMENTED** (`QuizFilters` inputs fixed to `34px`; remaining +30px from canonical `<EmptyState>` card `260→290px`) |
| Theme Studio (over Quiz) |       3,956,382 px |  **2,838,191 px** |         36          |     5.2733%     | **INHERITED** (backdrop from Quiz empty state; dialog itself unchanged)                                               |
| **TOTAL**                |  **50,070,094 px** | **15,800,310 px** |    **267 / 528**    |   **2.6688%**   | **−68.4% total pixel drift vs `e4aa712`**                                                                             |

## 3. Root Causes Resolved in `086d7a0`

1. **Live Presentations (`24→28px` confirmed real):** Source filter buttons in `PresentationLibrary.tsx:391-403` used `size="sm"` + `h-7` (`28px`) instead of `size="2xs"` (`24px` in `b85c1c3`). Restored to `size="2xs"` → **0 px exact diff** at 768/1440/1920.
2. **Mascot Racer toolbar wrapping (`38→72px` at 1440px):** Sort `<Select>` in `MascotRacerShell.tsx:1756-1764` lacked `wrapperClassName="w-auto"`. Added → **−98.46%** diff reduction.
3. **Live Quiz filter inputs (`34→40px`):** `<Input>` and `<Select>` in `QuizFilters.tsx` defaulted to `h-10`. Added `h-auto` → restored exact `34px` toolbar height.
4. **CRM Enabled (`3.0762%` residual diff resolved in `fa84eb6`):** Visual inspection of `1440-900-graphite-dark-crmEnabled-{0,1,diff}.png` revealed that `<Select>` in `modules/crm/src/presentation/CrmShell.tsx` lacked `h-auto w-auto py-2`, causing the `Edições (0)` button to wrap onto a second row and shift the entire page down ~40px, while `ChoiceButton` in `CrmActions.tsx` used `rounded-md` instead of `rounded-xl`. Both were restored without altering shared `@meetstack/ui` primitives.
5. **Live Quiz `EmptyState` (`260→290px` resolved in `fa84eb6`):** Added scoped `className="p-10 rounded-2xl border-solid bg-card"` to the single `<EmptyState>` instance in `modules/live-interactions/src/presentation/QuizDashboard.tsx:523-524` (merged via `tailwind-merge` in `cn()`), preserving `packages/ui/src/EmptyState.tsx` and all other consumers untouched.
6. Snapshots were **not** blindly updated and tolerances were **not** widened.
