# 05 — Component Ownership & Architectural Boundaries (Wave 2D)

## 1. Five-Layer Component Architecture

| Layer                     | Location                                                                            | Allowed Dependencies                                                    | Forbidden Dependencies                               |
| :------------------------ | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------- | :--------------------------------------------------- |
| **1. Design Tokens**      | `apps/web/src/styles/tokens.css`, `base.css`, `accessibility.css`                   | CSS custom properties only                                              | Hardcoded theme overrides, `hsl(undefined)`          |
| **2. UI Primitives**      | `packages/ui/src/*.tsx`                                                             | `react`, `lucide-react`, `@radix-ui/*`, `cva`, `clsx`, `tailwind-merge` | `apps/web`, `modules/*`, business logic, domain APIs |
| **3. UI Compositions**    | `packages/ui/src/*.tsx` & `engagement/*.tsx`                                        | Layer 2 primitives + browser APIs                                       | `apps/web`, `modules/*`, module-specific state       |
| **4. Domain Components**  | `packages/ui/src/engagement/*` or `apps/web/src/components/{admin,settings,docs}/*` | Layers 1–3 + `@meetstack/contracts`                                     | Cross-module imports (`modules/a` → `modules/b`)     |
| **5. Feature Components** | `modules/<tool-id>/src/presentation/*`                                              | Layers 1–4 + own module's `domain`/`application`/`infrastructure`       | Other modules' internals                             |

## 2. Governance Rules for New Components

Before creating any new React component, contributors and agents MUST:

1. Check `01-component-inventory.md` and `04-canonical-component-registry.md`.
2. Check `packages/ui/src/index.ts` for an existing primitive or composition.
3. Check the target domain's shared components (`apps/web/src/components/settings/SettingsPrimitives.tsx`, `AdminDialogSystem.tsx`, etc.).
4. Prefer composition or extending an existing component with a minimal prop over creating a new component.
5. Never move business rules, RBAC policies, or module-specific API orchestration into `packages/ui`.

## 3. API & Styling Standards

- Every interactive primitive MUST forward `ref`, accept `className` (merged via `cn()`), and support `disabled` / `aria-invalid` / keyboard navigation.
- Prefer composition (`FormField` wrapping `Input`/`Select`/`Textarea`) over mega-components with dozens of module-specific boolean props.
- Styling MUST use semantic CSS tokens (`var(--color-*)`, `bg-surface`, `text-foreground`, etc.) so all 6 theme families × 12 Light/Dark combinations and custom accent colors work without overrides.
- Respect `prefers-reduced-motion` (`motion-reduce:animate-none`) on all animated indicators.
- Maintain initial entry CSS budget `<= 210,000 bytes raw` and module CSS isolation (`live-presentation.css`, `quiz-motion.css`).

## 4. Deprecation & Testing Policy

- A component may only be deleted after verifying **0 static imports, 0 dynamic imports, 0 lazy routes, and 0 external package exports** depend on it.
- Every primitive and composition in `packages/ui` requires unit/DOM-interaction tests covering keyboard navigation, ARIA semantics, and disabled/error/loading states.
