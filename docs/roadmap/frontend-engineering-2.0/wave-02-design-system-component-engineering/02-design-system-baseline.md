# 02 — Design System Baseline (Wave 1)

- **Global CSS raw:** `223.34 kB` (`index-hXtedPyI.css`)
- **Global CSS gzip:** `33,546 bytes` (`32.76 kB`)
- **Entry JS raw:** `1,059.73 kB` (`index-B0oP7j_D.js`)
- **Vite build time:** `27.87s`
- **`hsl(undefined)` occurrences in `apps/web/src/index.css`:** `24` (2 per theme block across 6 theme families x Light/Dark)
- **Duplicate `--color-primary` / `--color-accent` declarations:** `48` total lines (24 duplicates)
- **Global module CSS imports:** `live-presentation.css` (1,735 LOC) and `quiz-motion.css` (169 LOC)
- **Priority admin components:** `UsersAdminPanel.tsx` (1,639 LOC), `SettingsAdminPanels.tsx` (1,462 LOC)
- **Missing `@meetstack/ui` primitives:** `Select`, `Table`, `Toast`, `EmptyState`, `ErrorState`, `Skeleton`/`LoadingState`.
