# 10 — Performance & Regression

| Metric                                | Wave 1 Baseline | Wave 2A (invalid — missing tokens) |       Wave 2 Final (`f309355` / frozen `93748ed`)       | Delta (Wave 1 → Final) |
| :------------------------------------ | :-------------: | :--------------------------------: | :-----------------------------------------------------: | :--------------------: |
| Entry Global CSS (raw)                |    223.34 kB    |    _179.43 kB (non-comparable)_    | **199.54 kB** (`index-rO2SFxSo.css`: **199,536 bytes**) | **-10.7%** (-23.80 kB) |
| Split CSS — `live-presentation.css`   |  _(in global)_  |                 —                  |        `src-Bkqn8GSK.css`: **23,581 bytes raw**         | Code-split into chunk  |
| Split CSS — `quiz-motion.css`         |  _(in global)_  |                 —                  |        `index-Bl1fDKRC.css`: **2,415 bytes raw**        | Code-split into chunk  |
| Total CSS (entry + split chunks)      |    223.34 kB    |                 —                  |                  **225,532 bytes raw**                  | +2.19 kB (real split)  |
| Theme blocks (`[data-theme-family=]`) |       12        |    0 (dropped by PostCSS order)    |                         **12**                          |       Preserved        |
| `hsl(undefined)` in dist              |       24        |                 0                  |                          **0**                          |       **-100%**        |
| Approved CSS budget (entry global)    |        —        |                 —                  |            **<= 210,000 bytes raw** (Wave 2)            |        **PASS**        |
| Future CSS optimization target        |        —        |                 —                  |            **< 100,000 bytes raw** (Wave 4)             |     Pending Wave 4     |
