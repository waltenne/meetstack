# 04 — Canonical Component Registry (Wave 2D)

Every canonical component below lives in `@meetstack/ui` (`packages/ui/src/`) unless marked as a Domain A (`apps/web`) composition.

## 1. UI Primitives (`@meetstack/ui`)

| Component     | File              | Variants / Key Props                                                                                                             | Notes                                                                           |
| :------------ | :---------------- | :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `Button`      | `Button.tsx`      | `variant` (`default`, `destructive`, `outline`, `secondary`, `ghost`, `link`), `size` (`default`, `sm`, `lg`, `icon`), `asChild` | Keep `primary`/`danger`/`md` aliases for backwards compatibility during Wave 2D |
| `Input`       | `Input.tsx`       | `error?: boolean`, native input props                                                                                            | `aria-invalid` wired                                                            |
| `Textarea`    | `Textarea.tsx`    | `error?: boolean`, native textarea props                                                                                         | `aria-invalid` wired                                                            |
| `Select`      | `Select.tsx`      | `error?: boolean`, `wrapperClassName`, native select props                                                                       | Styled native select + chevron                                                  |
| `Switch`      | `Switch.tsx`      | `checked`, `onCheckedChange`, `disabled`                                                                                         | `role="switch"` + `aria-checked`                                                |
| `Tabs`        | `Tabs.tsx`        | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`                                                                                 | Radix Tabs                                                                      |
| `Dialog`      | `Dialog.tsx`      | `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`                                    | Radix Dialog (built-in focus trap & restoration)                                |
| `Table`       | `Table.tsx`       | `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption`                         | Responsive `overflow-x-auto` wrapper                                            |
| `Badge`       | `Badge.tsx`       | `variant` (`default`, `secondary`, `destructive`, `outline`, `success`, `warning`, `info`)                                       | Semantic pill                                                                   |
| `StatusBadge` | `StatusBadge.tsx` | `status` (`live`, `draft`, `ended`, `idle`), `label`, `showDot`                                                                  | Respects `motion-reduce`                                                        |
| `Card`        | `Card.tsx`        | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`                                                | Surface container                                                               |
| `Progress`    | `Progress.tsx`    | `value`, `max`, `aria-label`                                                                                                     | Semantic `role="progressbar"`                                                   |
| `Separator`   | `Separator.tsx`   | `orientation`, `decorative`                                                                                                      | Radix Separator                                                                 |
| `Skeleton`    | `Skeleton.tsx`    | `className`                                                                                                                      | `aria-hidden`, `motion-reduce`                                                  |

## 2. UI Compositions (`@meetstack/ui`)

| Component                  | File                               | Purpose                                                                                               |
| :------------------------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `FormField`                | `FormField.tsx` _(new in Wave 2D)_ | Standard label + control + description + error wiring (`htmlFor`, `aria-describedby`, `aria-invalid`) |
| `EmptyState`               | `EmptyState.tsx`                   | Empty list/view state with icon, title, description, action                                           |
| `ErrorState`               | `ErrorState.tsx`                   | Error state with `role="alert"`, title, description, retry action                                     |
| `LoadingState`             | `Skeleton.tsx`                     | Accessible loading skeleton block (`role="status"`, `aria-busy`)                                      |
| `Toast` / `ToastContainer` | `Toast.tsx`                        | Accessible notifications (390px-safe container, consistent `aria-live`)                               |
| `AlertDialog`              | `engagement/AlertDialog.tsx`       | Confirmation dialog (focus trap, restoration, scroll lock, unique IDs)                                |
| `Sheet`                    | `engagement/Sheet.tsx`             | Side drawer (focus trap, restoration, scroll lock, unique IDs)                                        |

## 3. Engagement & Live Domain Components (`@meetstack/ui`)

| Component                                     | File                                  | Purpose                                                                                                |
| :-------------------------------------------- | :------------------------------------ | :----------------------------------------------------------------------------------------------------- |
| `SessionQRCode`                               | `SessionQRCode.tsx`                   | Standardized QR code panel with copy & status                                                          |
| `ParticipantCounter`                          | `ParticipantCounter.tsx`              | Accessible participant counter (`aria-live="polite"`)                                                  |
| `PresentationTimer`                           | `PresentationTimer.tsx`               | Accessible elapsed/target timer (`role="timer"`) + `formatElapsedTime`                                 |
| `EngagementCatalog*`                          | `engagement/EngagementCatalog.tsx`    | `EngagementCatalogHeader`, `EngagementResourceCard`, `EngagementResourceTable`, `EngagementEmptyState` |
| `StudioShell*`                                | `engagement/StudioShell.tsx`          | `StudioShell`, `StudioHeader`, `StudioToolbar`, `StudioSaveIndicator`, `StudioUnsavedChangesGuard`     |
| `StudioPreviewFrame`                          | `engagement/StudioPreviewFrame.tsx`   | Stage/Audience preview frame                                                                           |
| `CreateResourceDialog` / `ShareSessionDialog` | `engagement/EngagementDialogs.tsx`    | Standardized creation & session sharing dialogs                                                        |
| `LiveExperienceShells`                        | `engagement/LiveExperienceShells.tsx` | `LiveControlRoomShell`, `StageShell`, `AudienceShell`                                                  |
| `usePublicOrigin`                             | `usePublicOrigin.ts`                  | Cached `/api/tunnel` public origin resolver                                                            |
