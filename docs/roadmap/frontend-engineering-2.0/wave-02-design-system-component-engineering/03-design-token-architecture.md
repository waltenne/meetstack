# 03 — Design Token Architecture

- Extracted all 6 theme families (`original`, `graphite`, `slate`, `midnight`, `stone`, `studio`) x Light/Dark into `apps/web/src/styles/tokens.css`.
- Eliminated all `24` `hsl(undefined)` declarations:
  - `--color-primary-dark: hsl(undefined);` -> `--color-primary-dark: hsl(var(--primary));`
  - `--color-button-text: hsl(undefined);` -> `--color-button-text: hsl(var(--primary-foreground));`
- Removed all duplicate `--color-primary` and `--color-accent` declarations inside each theme block.
- Verified **0** occurrences of `hsl(undefined)` in both `apps/web/src/` and `apps/web/dist/`.
- Preserved 100% compatibility with Theme Studio, custom accent colors, density, text scale, high contrast, and reduced motion.
