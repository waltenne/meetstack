# 08 — Responsive & Accessibility Audit (WCAG 2.2 AA)

## 1. Pontos Positivos Confirmados

- **Overflow horizontal:** Zero overflow X detectado no baseline Playwright em `390×844` (mobile), `1440×900` (desktop) e `1920×1080` (telão Full HD).
- **Reduced Motion (`prefers-reduced-motion`):** Suporte consistente encontrado em `apps/web/src/index.css:808`, `html[data-motion="reduced"]`, `quiz-motion.css:157`, `live-presentation.css:1731`, `Confetti.tsx:20`, `StageView.tsx:197`, `StagePanel.tsx:369`, `RaceCanvas.tsx:62` e `PixelMascotSprite.tsx:67`.
- **Alto contraste e escala de texto:** Tokens `[data-contrast="high"]` e `[data-text-scale="sm|md|lg"]` presentes em `apps/web/src/index.css:828-856` com `focus-visible` outline de 2px.
- **Touch targets em mobile:** `apps/web/src/index.css:886-892` aplica `min-height: 2.75rem` (44px) em `button`/`select` dentro de `[data-density-surface]` abaixo de `767px`.

## 2. Problemas Identificados

1. **Hierarquia semântica de headings (`<h1>` ausente):**
   - No baseline Playwright (`evidence/baseline-metrics.json`), `/settings` e `/word-cloud` renderizaram com `h1: null` (em estado standalone/offline).
2. **Coerência de `min-height` de touch targets fora de `[data-density-surface]`:**
   - A regra de `44px` só se aplica dentro de `[data-density-surface]`; botões customizados em `Stage`, `Remote`, `Quiz` e `Mascot Racer` precisam de auditoria dedicada.
3. **Ausência de verificação automatizada de contraste e ARIA no CI:**
   - Não há `axe-core` / `@axe-core/playwright` configurado nos specs E2E.
4. **Screen readers e live regions:**
   - Estados dinâmicos de quiz, sorteio e reconexão em tempo real não possuem suite automatizada validando `aria-live` / gerenciamento de foco em modais.
5. **Regras de `prefers-reduced-motion` em 3D:**
   - Garantir que `MascotRacerThreeCanvas` respeite `prefers-reduced-motion` desativando câmeras dinâmicas ou caindo para fallback 2D quando apropriado.

## 3. Alvo de Evolução (Wave 5)

Evoluir sistematicamente para conformidade **WCAG 2.2 AA**: headings semânticos em todas as rotas, skip-link, focus-trap/restore em todos os dialogs/sheets, `aria-live` em feedback realtime e gate `axe-core` nos fluxos críticos.
