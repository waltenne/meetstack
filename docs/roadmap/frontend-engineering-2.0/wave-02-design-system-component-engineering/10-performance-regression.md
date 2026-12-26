# 10 — Performance & Regression

| Metric                   | Wave 1 Baseline | Wave 2 Candidate |       Delta        |
| :----------------------- | :-------------: | :--------------: | :----------------: |
| Global CSS (raw)         |    223.34 kB    |    179.43 kB     | -19.7% (-43.91 kB) |
| Global CSS (gzip)        |    32.76 kB     |     24.18 kB     | -26.2% (-8.58 kB)  |
| `hsl(undefined)` in dist |       24        |        0         |       -100%        |
| Entry JS (raw)           |   1,059.73 kB   |   1,066.10 kB    |       +0.6%        |
| Vite build time          |     27.87s      |      27.74s      |       -0.13s       |
