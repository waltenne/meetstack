# 01 — Wave 4 Discovery & Baseline

- **Baseline Freeze (Wave 3):** code `14257b4` / docs `83ef5b6`
- **Branch:** `refactor/frontend-performance-resource-optimization`
- **Worktree:** `~/Documents/projects/github-waltenne/meetstack-wave-4-performance`
- **Raw Evidence:** `evidence/wave-04/baseline-14257b4.json`

## Baseline Bundle Inventory (`14257b4`)

| Metric                           |            Raw             |    Gzip     |   Brotli    |       Target        |  Status  |
| :------------------------------- | :------------------------: | :---------: | :---------: | :-----------------: | :------: |
| Entry JS (`index-Dj3ETqdA.js`)   | **1,076,541 B** (1.03 MiB) |  314,221 B  |  249,730 B  | **< 500,000 B raw** | **OVER** |
| Entry CSS (`index-Bq6FIhpU.css`) | **199,367 B** (194.7 KiB)  |  27,516 B   |  20,842 B   | **< 100,000 B raw** | **OVER** |
| Total JS (184 chunks)            |        9,793,575 B         | 2,800,910 B | 2,313,587 B |          —          | Baseline |
| Total CSS (3 chunks)             |         225,363 B          |  33,702 B   |  26,338 B   |          —          | Baseline |

## Key Findings

1. All heavy route/module shells (`DocsView`, `SettingsView`, `PresentationShell`, `RaffleShell`, `QuizShell`, `WordCloudShell`, `CrmShell`, `MascotRacerShell`) are already `React.lazy()` code-split in `apps/web/src/App.tsx`.
2. `elk`, `mermaid.core`, `cynefin`, `cytoscape`, `three`, and `katex` are already in lazy chunks, NOT in `index-*.js`.
3. `index-Dj3ETqdA.js` (1,076 kB raw) is inflated because `apps/web/vite.config.ts` has no `build.rollupOptions.output.manualChunks` strategy, bundling React, ReactDOM, i18next, Framer Motion, Lucide, Zod, and Socket.IO into the single entry chunk.
4. `index-Bq6FIhpU.css` (199 kB raw, **20.8 kB Brotli**) contains Tailwind CSS + shared design-system tokens governed by the Visual Identity Preservation Policy; splitting it below 100 kB raw without a full redesign is documented as an architectural trade-off.
