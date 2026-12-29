# 05 — Shared Component Engineering (`packages/ui`)

Added and exported from `packages/ui/src/index.ts`:

- `Select` (`packages/ui/src/Select.tsx`): Accessible native select with decorative chevron, `error`/`aria-invalid`, `disabled`, `focus-visible` ring.
- `Table` (`packages/ui/src/Table.tsx`): `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption` with responsive `overflow-x-auto` wrapper.
- `Toast` (`packages/ui/src/Toast.tsx`): `Toast` (`default|success|warning|error|info`, `role="status"`/`role="alert"`, `aria-live`, accessible dismiss button) + `ToastContainer`.
- `EmptyState` (`packages/ui/src/EmptyState.tsx`): Icon, title, description, optional action slot.
- `ErrorState` (`packages/ui/src/ErrorState.tsx`): `role="alert"`, title, description, icon, optional retry action.
- `Skeleton` / `LoadingState` (`packages/ui/src/Skeleton.tsx`): Decorative `aria-hidden="true"` skeleton with `motion-reduce:animate-none` and accessible `role="status"` `aria-busy="true"` `LoadingState`.

Hardened existing primitives:

- `Input` (`packages/ui/src/Input.tsx`): Added `error?: boolean` prop wiring `aria-invalid` and destructive border/ring.
- `Textarea` (`packages/ui/src/Textarea.tsx`): Added `error?: boolean` prop wiring `aria-invalid` and destructive border/ring.
