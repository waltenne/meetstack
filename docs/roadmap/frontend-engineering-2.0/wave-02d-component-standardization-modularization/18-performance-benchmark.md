# 18 — Performance & Engineering Benchmark (Wave 2D)

- **Baseline SHA:** `e56dda2`
- **Final Candidate Code SHA:** `fa84eb6`
- **Environment:** Node `24.15.0`, pnpm `10.34.9`, Playwright `1.66.0`, Chromium `160.0.8195.19`

## 1. Architecture Metrics (`e56dda2` vs `fa84eb6` — current provenance)

Re-measured directly on `fa84eb6` with `node scripts/ci/wave2d-metrics.mjs --json`:

| Metric                              | Baseline (`e56dda2`) | Final (`fa84eb6`) |             Delta             |
| :---------------------------------- | :------------------: | :---------------: | :---------------------------: |
| Implementation TS/TSX files         |         252          |        322        |              +70              |
| Implementation LOC                  |        89,879        |      92,355       |            +2,476             |
| Files `>= 500 LOC`                  |          51          |        54         |              +3               |
| Monoliths `>= 1,000 LOC` (TSX + TS) |     27 (22 + 5)      |    10 (5 + 5)     |       −17 (−77.3% TSX)        |
| `@meetstack/ui` consumers           |          85          |        145        |         +60 (+70.6%)          |
| Canonical JSX usages (static)       |         601          |       1,043       |         +442 (+73.5%)         |
| Eligible legacy total               |         544          |        104        |         −440 (−80.9%)         |
| Entry CSS (raw, budget `<= 210KB`)  |       198,162        |      199,310      |  +1,148 (10,690 B headroom)   |
| Total CSS (3 files)                 |       224,158        |      225,306      |            +1,148             |
| JS chunks / Total JS                |  185 / 9,782,408 B   | 186 / 9,784,007 B | +1 chunk / +1,599 B (+0.016%) |

## 2. Production Build — Historical Alternating Runs (`e56dda2` vs `e4aa712`)

> **Provenance note:** 3 alternating build timings and gzip/Brotli comparisons were captured on `e4aa712`. On `fa84eb6`, the Vite production build completed cleanly in `34s` (`BUILD_OK`, `/tmp/w2d-visual-certification/cand_fa84eb6.log`).

| Metric (bytes unless stated)         |  Baseline (`e56dda2`)  | Historical (`e4aa712`) |            Delta            |
| :----------------------------------- | :--------------------: | :--------------------: | :-------------------------: |
| Wall time median [min–max] (s)       | 52.887 [50.667–86.645] | 62.289 [56.801–65.186] | +17.8% (overlapping ranges) |
| JS chunks in `dist/assets`           |          185           |          186           |             +1              |
| Total JS                             |       9,782,408        |       9,783,899        |      +1,491 (+0.015%)       |
| Initial JS (raw)                     |       1,066,946        |       1,068,248        |       +1,302 (+0.12%)       |
| Initial JS gzip 9 / Brotli 11        |   311,520 / 247,501    |   311,927 / 247,778    |         +407 / +277         |
| Total CSS (3 files)                  |        224,158         |        225,250         |           +1,092            |
| Entry CSS (raw, budget `<= 210,000`) |        198,162         |        199,254         | +1,092 (10,746 B headroom)  |
| Entry CSS gzip 9 / Brotli 11         |    27,342 / 20,795     |    27,498 / 20,881     |         +156 / +86          |

## 3. Runtime Metrics — Static Dist (`e56dda2` vs `e4aa712`, historical) & Authenticated API (`fa84eb6`, current)

| Route                       |    SHA    | FCP (ms) | LCP (ms) |  CLS  | Load (ms) |
| :-------------------------- | :-------: | :------: | :------: | :---: | :-------: |
| `/docs`                     | `e56dda2` |   252    |   384    |   0   |    203    |
| `/docs`                     | `e4aa712` |   160    |   256    |   0   |    126    |
| `/`                         | `e56dda2` |   172    |   228    | 0.193 |    125    |
| `/`                         | `e4aa712` |   196    |   212    | 0.001 |    129    |
| `/tools/live-presentations` | `e56dda2` |   292    |   332    | 0.014 |    203    |
| `/tools/live-presentations` | `e4aa712` |   272    |   324    | 0.010 |    222    |
| `/tools/raffle`             | `e56dda2` |   164    |   216    | 0.014 |    116    |
| `/tools/raffle`             | `e4aa712` |   176    |   204    | 0.010 |    118    |

- **Zero uncaught page errors** across all 24 static samples (`e4aa712`).
- **Authenticated Runtime Benchmark (`fa84eb6`, live disposable R1 stack via nginx `http://127.0.0.1:3100`, `n=20` sequential requests with HttpOnly session cookie):**
  - `GET /api/auth/me`: `p50 = 5.50ms`, `p95 = 59.00ms` (cold first hit), `max = 59.00ms`
  - `GET /api/tools`: `p50 = 3.44ms`, `p95 = 4.40ms`, `max = 4.40ms`
- Temporary detached worktree `/tmp/w2d-bench-e56dda2` removed cleanly.
