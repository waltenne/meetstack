# 04 — CSS Architecture & Isolation

- Decomposed `apps/web/src/index.css` (894 LOC) into:
  - `apps/web/src/styles/tokens.css`
  - `apps/web/src/styles/base.css`
  - `apps/web/src/styles/accessibility.css`
- Removed global `@import` of `live-presentation.css` (1,735 LOC) and `quiz-motion.css` (169 LOC) from `apps/web/src/index.css`.
- Moved CSS imports into lazy-loaded module entrypoints:
  - `modules/live-presentations/src/presentation/`: `PresentationShell.tsx`, `StageView.tsx`, `DeckPreparationView.tsx`, `AudienceView.tsx`, `RemoteControlView.tsx`
  - `modules/live-interactions/src/presentation/`: `QuizShell.tsx`, `QuizStageView.tsx`, `QuizParticipantView.tsx`, `InteractionsShell.tsx`, `InteractionStageView.tsx`, `InteractionAudienceView.tsx`
- Fixed `@import` ordering in `apps/web/src/index.css` so PostCSS emits no ordering warnings.
- **Result:** Global CSS dropped from `223.34 kB raw (32.76 kB gzip)` to `179.43 kB raw (24.18 kB gzip)` (`-19.7% raw / -26.2% gzip`).
- **Reconciliation on < 100 kB raw target:** Remaining ~179 kB is Tailwind v4 utility output generated from `@source "../../../modules"` and `@source "../../../packages/ui/src"` plus 6 theme families x Light/Dark tokens. Reaching < 100 kB raw requires Wave 4-level CSS/Tailwind source scoping and is explicitly recorded for maintainer approval.
