# 04 — Design System Audit

## 1. Inventário de Design Tokens e Primitivos

- **CSS global (`apps/web/src/index.css`, 894 LOC):** Define famílias de tema via `[data-theme-family]`, tokens HSL semânticos (`--background`, `--foreground`, `--card`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--success`, `--warning`, `--info`, `--sidebar-*`), densidade (`[data-density="compact|comfortable|spacious"]`), escala de texto (`[data-text-scale="sm|md|lg"]`) e alto contraste (`[data-contrast="high"]`).
- **Tailwind CSS v4 (`apps/web/tailwind.config.js`):** `darkMode: "class"`, mapeando tokens HSL semânticos e `borderRadius` via `--radius`.
- **Primitivos compartilhados (`packages/ui/src`, 3.603 LOC):**
  - Core: `Button.tsx`, `Card.tsx`, `Badge.tsx`, `StatusBadge.tsx`, `Tabs.tsx`, `Switch.tsx`, `Progress.tsx`, `Separator.tsx`, `Dialog.tsx`, `MeetStackLogo.tsx`.
  - Engagement Shells: `StudioShell.tsx` (517 LOC), `LiveExperienceShells.tsx` (339 LOC), `EngagementCatalog.tsx` (312 LOC), `EngagementDialogs.tsx` (281 LOC), `StudioPreviewFrame.tsx`, `AlertDialog.tsx`, `Sheet.tsx`.
  - Utilitários: `SlideMarkdownRenderer.tsx` (458 LOC), `SessionQRCode.tsx` (277 LOC), `PresentationTimer.tsx`, `Confetti.tsx`, `ParticipantCounter.tsx`, `usePublicOrigin.ts`, `studio-fetch.ts`.
- **Iconografia:** `lucide-react` v1.94.0 (padronizada).

## 2. Problemas Identificados

1. **Valores inválidos e duplicatas em `:root` (`apps/web/src/index.css:54-66` e dark mode):**
   - `--color-primary-dark: hsl(undefined);` e `--color-button-text: hsl(undefined);` aparecem literalmente no CSS gerado.
   - `--color-primary` e `--color-accent` são declarados duas vezes seguidas em cada bloco de tema.
2. **Primitivos ausentes em `packages/ui`:**
   - Não há primitivos canônicos compartilhados para `Input`, `Textarea`, `Select`, `Table`, `Toast`/`Notification`, `EmptyState`, `ErrorState` e `Skeleton`/`LoadingState`. Isso força cada módulo a reimplementar estilos inline ou padrões divergentes.
3. **Vazamento de CSS de módulo para o escopo global:**
   - `apps/web/src/index.css:1-2` importa `live-presentation.css` (1.735 LOC) e `quiz-motion.css` diretamente no bundle global.
4. **Screenshots reais de referência:**
   - `evidence/screenshots/home-desktop-light.png` e `home-desktop-dark.png` (tema claro/escuro consistentes, sem overflow horizontal).
   - `evidence/screenshots/docs-desktop-light.png` (portal integrado com 797 nós DOM).
   - `evidence/screenshots/settings-desktop-light.png` e `wordcloud-desktop-light.png` (sem `<h1>` visível no estado offline/standalone).
