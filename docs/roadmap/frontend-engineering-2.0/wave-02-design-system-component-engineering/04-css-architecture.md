# 04 — CSS Architecture & Isolation

- Decomposed \`apps/web/src/index.css\` (894 LOC) into:
  - \`apps/web/src/styles/tokens.css\` (21,967 bytes raw source)
  - \`apps/web/src/styles/base.css\` (2,212 bytes raw source)
  - \`apps/web/src/styles/accessibility.css\` (1,812 bytes raw source)
- **Wave 2B critical fix:** Placed \`@import "./styles/*.css";\` before \`@config\`/\`@source\` in \`apps/web/src/index.css\`. Previously PostCSS dropped \`tokens.css\` (0 \`[data-theme-family=]\` blocks in dist). Verified after rebuild: **12 \`[data-theme-family=]\` blocks restored**, **0 \`hsl(undefined)\`**, **0 \`live-presentation\` leakage**, **0 \`quiz-motion\` leakage**.
- Added \`src/css.d.ts\` (\`declare module "*.css";\`) in \`modules/live-interactions\` and \`modules/live-presentations\` so side-effect CSS imports pass \`tsc\`.
- **Result:** Global CSS \`223,34 kB raw\` (Wave 1) → **\`199,69 kB raw\`** (Wave 2B, all 12 theme blocks intact, **-10.6% raw**).
- **Budget reconciliation (< 100 kB raw target):** The remaining ~199.7 kB is Tailwind v4 utilities generated from \`@source "../../../modules"\` and \`@source "../../../packages/ui/src"\` plus 6 theme families × Light/Dark tokens (~22 kB source). Reaching < 100 kB raw requires Wave 4-level CSS/Tailwind source scoping and is submitted for maintainer approval without dropping needed classes or themes.
