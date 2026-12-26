# 18 — Performance & Engineering Benchmark (Wave 2D)

- **Baseline SHA:** `e56dda2`
- **Candidate Code SHA:** `fa84eb6` (architecture & build metrics verified on `fa84eb6`: `322` impl files, `92,355` LOC, `10` monoliths `>= 1,000 LOC`, `145` UI consumers, entry CSS `199,310 B <= 210,000 B`, JS `186` chunks / `9,784,007 B`)
- **Environment:** Node `24.15.0`, pnpm `10.34.9`, Playwright `1.66.0`, Chromium `160.0.8195.19`

## 1. Architecture Metrics

| Metric                              | Baseline (`e56dda2`) | Candidate (`e4aa712`) |      Delta       |
| :---------------------------------- | :------------------: | :-------------------: | :--------------: |
| Implementation TS/TSX files         |         252          |          322          |       +70        |
| Implementation LOC                  |        89,879        |        92,345         |      +2,466      |
| Mean LOC / file                     |        356.66        |        286.79         | −69.87 (−19.6%)  |
| Median LOC / file                   |        174.0         |         176.5         |       +2.5       |
| Monoliths `>= 1,000 LOC` (TSX + TS) |     27 (22 + 5)      |      10 (5 + 5)       | −17 (−77.3% TSX) |
| `@meetstack/ui` consumers           |          85          |          145          |   +60 (+70.6%)   |
| Canonical JSX usages (static)       |         601          |         1,043         |  +442 (+73.5%)   |
| Eligible legacy total               |         544          |          104          |  −440 (−80.9%)   |

## 2. Production Build (3 alternating runs each)

| Metric (bytes unless stated)         |  Baseline (`e56dda2`)  | Candidate (`e4aa712`)  |            Delta            |
| :----------------------------------- | :--------------------: | :--------------------: | :-------------------------: |
| Wall time median [min–max] (s)       | 52.887 [50.667–86.645] | 62.289 [56.801–65.186] | +17.8% (overlapping ranges) |
| JS chunks in `dist/assets`           |          185           |          186           |             +1              |
| Total JS                             |       9,782,408        |       9,783,899        |      +1,491 (+0.015%)       |
| Initial JS (raw)                     |       1,066,946        |       1,068,248        |       +1,302 (+0.12%)       |
| Initial JS gzip 9 / Brotli 11        |   311,520 / 247,501    |   311,927 / 247,778    |         +407 / +277         |
| Total CSS (3 files)                  |        224,158         |        225,250         |           +1,092            |
| Entry CSS (raw, budget `<= 210,000`) |        198,162         |        199,254         | +1,092 (10,746 B headroom)  |
| Entry CSS gzip 9 / Brotli 11         |    27,342 / 20,795     |    27,498 / 20,881     |         +156 / +86          |

## 3. Runtime Metrics (Playwright static dist, 3 fresh contexts/route)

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

- **Zero uncaught page errors** across all 24 static samples.
- **Authenticated Runtime Benchmark (`fa84eb6`, live disposable R1 stack via nginx `http://127.0.0.1:3100`, `n=20` sequential requests with HttpOnly session cookie):**
  - `GET /api/auth/me`: `p50 = 5.50ms`, `p95 = 59.00ms` (cold first hit), `max = 59.00ms`
  - `GET /api/tools`: `p50 = 3.44ms`, `p95 = 4.40ms`, `max = 4.40ms`
- Temporary detached worktree `/tmp/w2d-bench-e56dda2` removed cleanly.
