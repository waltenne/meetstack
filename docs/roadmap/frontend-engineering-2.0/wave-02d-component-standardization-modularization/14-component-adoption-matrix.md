# 14 — Component Adoption Matrix (Wave 2D)

- **Candidate Code SHA:** `e4aa712`
- **Baseline SHA:** `e56dda2`
- **Scanner:** `node scripts/ci/wave2d-metrics.mjs --json`

## 1. Global Before / After Summary

| Metric                                                | Baseline (`e56dda2`) | Candidate (`e4aa712`) |             Delta             |
| :---------------------------------------------------- | :------------------: | :-------------------: | :---------------------------: |
| Implementation TS/TSX files                           |         252          |          322          |         +70 (+27.8%)          |
| Implementation LOC                                    |        89,879        |        92,345         |        +2,466 (+2.7%)         |
| Mean LOC / file                                       |        356.66        |        286.79         |        −69.87 (−19.6%)        |
| Median LOC / file                                     |        174.0         |         176.5         |             +2.5              |
| Monoliths `>= 1,000 LOC` (TSX + TS)                   |     27 (22 + 5)      |    **10 (5 + 5)**     | **−17 (−63.0% / −77.3% TSX)** |
| `@meetstack/ui` consumer files                        |          85          |        **145**        |       **+60 (+70.6%)**        |
| Canonical JSX usages (static)                         |         601          |       **1,043**       |       **+442 (+73.5%)**       |
| Eligible legacy `<button>`                            |         512          |        **93**         |       **−419 (−81.8%)**       |
| Eligible legacy `<input>` / `<select>` / `<textarea>` |      0 / 0 / 0       |     **0 / 0 / 0**     |       100% consolidated       |
| Eligible legacy `fixed-inset-modal`                   |          28          |         **7**         |       **−21 (−75.0%)**        |
| Eligible legacy `<table>`                             |          4           |         **4**         |    4 justified exceptions     |
| Total eligible legacy primitives                      |         544          |        **104**        |       **−440 (−80.9%)**       |
| Component governance violations                       |          0           |         **0**         |             PASS              |

## 2. Adoption Matrix by Module (`e4aa712`)

Adoption percentage denominator = `canonicalUsages / (canonicalUsages + eligibleLegacy)`.

| Domain / Module                                       | `@meetstack/ui` Consumers |  Monoliths `>= 1,000 LOC`   | Eligible `<button>` | Eligible `modal` | Eligible `<table>` | Governance Violations |
| :---------------------------------------------------- | :-----------------------: | :-------------------------: | :-----------------: | :--------------: | :----------------: | :-------------------: |
| Core / Web Shell (`apps/web/src`)                     |            64             |          0 `.tsx`           |         89          |        3         |   4 (justified)    |           0           |
| CRM (`modules/crm/src`)                               |            14             |              0              |          0          |        0         |         0          |           0           |
| Live Interactions (`modules/live-interactions/src`)   |            36             |           2 `.ts`           |          0          |        0         |         0          |           0           |
| Live Presentations (`modules/live-presentations/src`) |            20             |     3 `.tsx` + 2 `.ts`      |    4 (justified)    | 3 (2 non-dialog) |         0          |           0           |
| Live Raffle (`modules/live-raffle/src`)               |             8             |              0              |          0          |  1 (non-dialog)  |         0          |           0           |
| Mascot Racer (`modules/mascot-racer/src`)             |             3             |     2 `.tsx` + 1 `.ts`      |          0          |        0         |         0          |           0           |
| Shared UI (`packages/ui/src`)                         |      Canonical owner      |              0              |         N/A         |       N/A        |        N/A         |           0           |
| **Total**                                             |          **145**          | **10 (5 `.tsx` + 5 `.ts`)** |       **93**        |      **7**       |       **4**        |         **0**         |

## 3. Canonical Adoption Rate

- **Global Canonical Ratio:** `1,043 / (1,043 + 104)` = **90.93%** (excluding the 4 justified `<table>`, 4 justified `AudienceView` emoji/vote `<button>`, and 3 non-dialog `fixed-inset` overlays: `1,043 / (1,043 + 93)` = **91.81%**).
- **Engagement Modules (`crm`, `live-interactions`, `live-raffle`, `mascot-racer`):** **100%** raw `<button>` and `<table>` consolidation.
