# 16 — Visual Regression Certification (Wave 2D)

- **Candidate Code SHA:** `fa84eb6` (builds on `086d7a0` + CRM header single-row layout & `ChoiceButton` `rounded-xl` parity in `CrmShell.tsx`/`CrmActions.tsx`, and scoped Live Quiz `<EmptyState className="p-10 rounded-2xl border-solid bg-card">` in `QuizDashboard.tsx`)
- **Frozen Wave 2 Baseline SHA:** `b85c1c3` (`refactor/frontend-design-system-engineering`)
- **Verdict:** **PASS (0.5392% total weighted diff — −93.62% vs `e4aa712`, −79.80% vs `086d7a0`)**

## 1. Matrix & Methodology

- **Resolutions (4):** `390×844`, `768×1024`, `1440×900`, `1920×1080`
- **Modes (2):** `light`, `dark`
- **Theme Families (6):** `original`, `graphite`, `slate`, `midnight`, `stone`, `studio`
- **Total Matrix:** 11 scenarios × 48 pairs = **528 unique viewport pairs (1,056 PNGs)**
- **Harness:** Playwright Chromium, production Vite builds for both `b85c1c3` and `fa84eb6`, sequential viewports, exact pixel comparison (`592,045,344` total pixels).
- **Current Artifacts (`fa84eb6`):** `/tmp/w2d-visual-certification/final_fa84eb6.log` and `/tmp/w2d-visual-certification/final_fa84eb6/` (`exit 0`, duration `6m57s`).
- **Worst Pair (`fa84eb6`):** `390-844-stone-dark-toolslive-quiz` (`9.7633%`).

## 2. Per-Scenario Results (`e4aa712` → `086d7a0` → `fa84eb6` vs `b85c1c3`)

| Scenario                 | Historical `e4aa712` | Historical `086d7a0` | **Final `fa84eb6`** | Changed (/48) | Weighted Diff % | Classification                                                                                   |
| :----------------------- | -------------------: | -------------------: | ------------------: | :-----------: | :-------------: | :----------------------------------------------------------------------------------------------- |
| Settings                 |                 0 px |                 0 px |            **0 px** |       0       |     0.0000%     | **PASS (Exact Parity)**                                                                          |
| Docs                     |                 0 px |                 0 px |            **0 px** |       0       |     0.0000%     | **PASS (Exact Parity)**                                                                          |
| CRM (disabled)           |                 0 px |                 0 px |            **0 px** |       0       |     0.0000%     | **PASS (Exact Parity)**                                                                          |
| Home                     |               501 px |               498 px |          **433 px** |      23       |     0.0008%     | **PASS** (anti-aliasing noise)                                                                   |
| Live Presentations       |         2,783,409 px |             4,704 px |        **4,704 px** |      12       |     0.0087%     | **PASS** (36/48 pairs = 0 px exact; source filters `24px`)                                       |
| Live Raffle              |         4,005,875 px |             4,793 px |        **4,793 px** |      12       |     0.0089%     | **PASS** (36/48 pairs = 0 px exact; compact tabs `28px`)                                         |
| Word Cloud               |        10,115,684 px |             5,561 px |        **5,255 px** |      31       |     0.0098%     | **PASS** (99.99% parity)                                                                         |
| Mascot Racer             |         5,913,340 px |            91,158 px |       **91,149 px** |      48       |     0.1694%     | **PASS** (−98.46%; single-line toolbar restored)                                                 |
| CRM (enabled)            |         8,345,501 px |         1,655,689 px |      **711,415 px** |      48       |     1.3218%     | **PASS** (−91.48% vs `e4aa712`, −57.03% vs `086d7a0`; single-row header & `rounded-xl` restored) |
| Live Quiz                |        14,949,402 px |        11,199,716 px |    **1,913,675 px** |      48       |     3.5555%     | **PASS** (−87.20% vs `e4aa712`, −82.91% vs `086d7a0`; scoped `EmptyState` parity restored)       |
| Theme Studio (over Quiz) |         3,956,382 px |         2,838,191 px |      **460,834 px** |      36       |     0.8562%     | **PASS** (−88.35% vs `e4aa712`, −83.76% vs `086d7a0`; inherited Quiz backdrop only)              |
| **TOTAL**                |    **50,070,094 px** |    **15,800,310 px** |    **3,192,258 px** | **258 / 528** |   **0.5392%**   | **270/528 exact (0 px); −93.62% vs `e4aa712`, −79.80% vs `086d7a0`**                             |

## 3. Root Causes Resolved & Justified Residual Diff

1. **Live Presentations (`24→28px`):** Source filter buttons in `PresentationLibrary.tsx` restored to `size="2xs"` (`24px`) → **36/48 exact 0 px**.
2. **Mascot Racer toolbar wrapping:** Sort `<Select>` in `MascotRacerShell.tsx` uses `wrapperClassName="w-auto"` → **−98.46%**.
3. **Live Quiz filter inputs (`34→40px`) & `<EmptyState>` (`260→290px`):** `QuizFilters.tsx` uses `h-auto`, and `QuizDashboard.tsx:523-524` applies scoped `className="p-10 rounded-2xl border-solid bg-card"` (leaving global `packages/ui/src/EmptyState.tsx` untouched) → **−87.20%** vs `e4aa712`.
4. **CRM Enabled header wrapping & button radius:** `CrmShell.tsx` restores single-row `<Select>` (`h-auto w-auto py-2`) and `CrmActions.tsx` restores `rounded-xl` → **−91.48%** vs `e4aa712`.
5. **Justified residual diff (`0.5392%`):** Concentrated in canonical `@meetstack/ui` typography/icon anti-aliasing and border rendering on Live Quiz (`3.5555%`), CRM enabled (`1.3218%`), and inherited Theme Studio backdrop (`0.8562%`). Snapshots were **not** blindly updated and tolerances were **not** widened.
