# 09 — Visual Regression & Identity Preservation

- **Identity preservation:** No redesign performed; green identity, Light/Dark modes, Theme Studio, 6 theme families, density, text scale, high contrast, reduced motion, Lucide icons, and shadcn/ui preserved. Dark-mode `--color-button-text` fixed to `#ffffff` (`6.11:1` contrast on `#356c58`). Note: `EngagementAccess.tsx` intentionally adopts shared `Card`/`Input`/`Button`/`LoadingState`/`ErrorState` primitives.
- **Executed Visual Matrix (`docs/roadmap/frontend-engineering-2.0/evidence/wave-02/`):**
  - **17 screenshots captured**, **21 automated checks executed**, **0 console/page errors**, **0 horizontal overflows**.
  - Viewports covered: `390×844`, `768×1024`, `1440×900`, `1920×1080` (Light & Dark modes).
  - Theme & accessibility checks: all 6 theme families (`original`, `graphite`, `slate`, `midnight`, `stone`, `studio`) × Light/Dark, custom accent color, density (`compact`), text scale (`large`), and high contrast (`data-contrast="high"`).
- **Coverage boundary:** The visual matrix above covers the rendered shell/home surface and theme/accessibility attribute matrix. Authenticated full-flow screenshots for the 5 embedded-server Playwright specs that hit local bootstrap `403` (`accent-color-experience.spec.ts`, `access-control-settings.spec.ts`, `appearance-3.0.spec.ts`, `settings-experience-v2.spec.ts`, `user-quick-settings.spec.ts`) remain **mandatory homologation pending items**.
