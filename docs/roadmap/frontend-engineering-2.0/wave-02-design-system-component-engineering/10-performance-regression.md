# 10 — Performance & Regression

| Metric                                | Wave 1 Baseline | Wave 2A (invalid — missing tokens) | Wave 2B/2C (valid — 12 theme blocks) |  Delta (Wave 1 → 2C)   |
| :------------------------------------ | :-------------: | :--------------------------------: | :----------------------------------: | :--------------------: |
| Global CSS (raw)                      |    223.34 kB    |    _179.43 kB (non-comparable)_    |   **199.69 kB** (`199,692 bytes`)    | **-10.6%** (-23.65 kB) |
| Theme blocks (`[data-theme-family=]`) |       12        |    0 (dropped by PostCSS order)    |                **12**                |       Preserved        |
| `hsl(undefined)` in dist              |       24        |                 0                  |                **0**                 |       **-100%**        |
| Approved CSS budget                   |        —        |                 —                  |  **<= 210,000 bytes raw** (Wave 2)   |        **PASS**        |
| Future CSS optimization target        |        —        |                 —                  |   **< 100,000 bytes raw** (Wave 4)   |     Pending Wave 4     |
| Entry JS (raw)                        |   1,059.73 kB   |            1,066.10 kB             | _pending full rebuild confirmation_  |           —            |
