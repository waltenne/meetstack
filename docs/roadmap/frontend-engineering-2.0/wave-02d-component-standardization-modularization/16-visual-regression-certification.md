# 16 — Visual Regression Certification (Wave 2D)

- **Candidate Code SHA:** `e4aa712`
- **Frozen Wave 2 Baseline SHA:** `b85c1c3` (`refactor/frontend-design-system-engineering`)
- **Verdict:** **FAIL — Visual parity not certified (288 module pairs exhibit unapproved drift)**

## 1. Matrix & Methodology

- **Resolutions (4):** `390×844`, `768×1024`, `1440×900`, `1920×1080`
- **Modes (2):** `light`, `dark`
- **Theme Families (6):** `original`, `graphite`, `slate`, `midnight`, `stone`, `studio`
- **Combinations per Scenario:** `4 × 2 × 6 = 48`
- **Total Scenarios:** 11 (**528 unique viewport pairs / 1,056 PNGs**)
- **Harness:** Playwright Chromium, production Vite builds for both SHAs, shared test API via `inject`/`bootstrapAdminSession`, PT-BR UI, `comfortable` density, `#356c58` accent, reduced motion, animations disabled. Exact pixel comparison (`592,045,344` total pixels; `50,070,094` differing = `8.4571%`).
- **Artifacts:** `/tmp/w2d-visual-certification/` (`summary.json`, `final/*-0.png`, `*-1.png`, `*-diff.png`). Temp Wave 2 worktree removed cleanly after run.

## 2. Per-Scenario Results

| Scenario                 | Changed Pairs (/48) | Differing Pixels (/53,822,304) | Weighted Diff % | Classification                                                                               |
| :----------------------- | :-----------------: | :----------------------------: | :-------------: | :------------------------------------------------------------------------------------------- |
| Settings                 |          0          |               0                |     0.0000%     | **PASS (Exact Parity)**                                                                      |
| Docs                     |          0          |               0                |     0.0000%     | **PASS (Exact Parity)**                                                                      |
| CRM (disabled)           |          0          |               0                |     0.0000%     | **PASS (Exact Parity)**                                                                      |
| Home                     |         28          |              501               |     0.0009%     | **False Positive** (anti-aliasing, max RGB delta 9/255)                                      |
| Theme Studio (over Quiz) |         36          |           3,956,382            |     7.3508%     | **False Positive for Dialog** (inherited quiz backdrop; 0 px diff within 12px dialog inset)  |
| Live Presentations       |         48          |           2,783,409            |     5.1715%     | **REGRESSION** (filter buttons `24→28px`)                                                    |
| Live Raffle              |         48          |           4,005,875            |     7.4428%     | **REGRESSION** (tabs `28→36px`; inactive tabs muted text on `bg-primary` — contrast concern) |
| Mascot Racer             |         48          |           5,913,340            |    10.9868%     | **REGRESSION** (tabs `28→36px`; inactive tabs muted text on `bg-primary` — contrast concern) |
| CRM (enabled)            |         48          |           8,345,501            |    15.5057%     | **REGRESSION** (controls wrap at 390px, shifting content down)                               |
| Word Cloud               |         48          |           10,115,684           |    18.7946%     | **REGRESSION** (empty state and spacing shift)                                               |
| Live Quiz                |         48          |           14,949,402           |    27.7755%     | **REGRESSION** (controls wrap at 390px, shifting content down)                               |

## 3. Required Remediation Before Wave 2D Closure

1. Fix Raffle & Mascot Racer inactive tab styling (restore transparent background instead of `bg-primary` with muted text, and compact height `28px`).
2. Fix Live Presentations filter button sizing (`24px` vs `28px`) and 390px mobile wrapping in Live Quiz and CRM enabled views.
3. Reconcile Word Cloud empty state/spacing drift and re-run the 528-pair visual matrix.
4. Snapshots were **not** blindly updated.
