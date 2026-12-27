# Configuration Dialogs 2.0 — Discovery & Inventory

- **Initiative:** `Configuration Dialogs 2.0` (isolated UI/UX initiative; separate from Wave 6 `refactor/frontend-realtime-resilience`)
- **Baseline:** Wave 5 frozen candidate `refactor/frontend-responsive-accessibility` (`20a0bc3`)
- **Branch / Worktree:** `feat/configuration-dialogs-2-0` (`/home/waltenne/Documents/projects/github-waltenne/meetstack-configuration-dialogs-2-0`)

## Classification Legend

- `MIGRATE`: Configuration, administration, or editing drawers/sheets eligible to migrate to canonical `ConfigurationDialog`.
- `KEEP_LATERAL`: Contextual navigation sidebars or live-session auxiliary controls that must remain lateral.
- `KEEP_MODAL_OR_ALIGN`: Existing centered dialogs/modals that already use a centered pattern (candidates for future alignment, not right-side drawers).

## 1. Right-Side Drawers / `Sheet` Usages (Primary Migration Targets)

| File                                                                  | Module                           | Purpose                                                                                                                                                                    | Current Component         | Classification | Status               |
| --------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------- | -------------------- |
| `apps/web/src/components/modules/ModuleConfigSheet.tsx`               | Module Manager (`apps/web`)      | Configure module availability, lifecycle, disable policy, internal testers, presentation sources, dependencies/impact, workspace overrides, audit history, and kill switch | `Sheet` (`@meetstack/ui`) | `MIGRATE`      | First migration case |
| `modules/live-presentations/src/presentation/DeckPreparationView.tsx` | Live Presentations               | Deck preparation settings / slide configuration slide-over panel                                                                                                           | `Sheet` (`@meetstack/ui`) | `MIGRATE`      | Planned (Phase 4)    |
| `modules/live-interactions/src/presentation/WordCloudDashboard.tsx`   | Word Cloud (`live-interactions`) | Word cloud session settings / details slide-over                                                                                                                           | `Sheet` (`@meetstack/ui`) | `MIGRATE`      | Planned (Phase 4)    |
| `modules/live-interactions/src/presentation/WordCloudBuilder.tsx`     | Word Cloud (`live-interactions`) | Word cloud builder configuration slide-over                                                                                                                                | `Sheet` (`@meetstack/ui`) | `MIGRATE`      | Planned (Phase 4)    |

## 2. Contextual Navigation & Live-Session Sidebars (Keep Lateral)

| File                                                                | Module             | Purpose                                 | Classification | Reason                           |
| ------------------------------------------------------------------- | ------------------ | --------------------------------------- | -------------- | -------------------------------- |
| `apps/web/src/components/Sidebar.tsx`                               | App Shell          | Main app navigation sidebar             | `KEEP_LATERAL` | Persistent contextual navigation |
| `apps/web/src/components/admin/AdminSidebar.tsx`                    | Admin Shell        | Administration section navigation       | `KEEP_LATERAL` | Persistent contextual navigation |
| `apps/web/src/layouts/AdministrationLayout.tsx`                     | Admin Shell        | Layout shell hosting admin sidebar      | `KEEP_LATERAL` | Layout container                 |
| `apps/web/src/layouts/DocumentationLayout.tsx`                      | Docs Shell         | Layout shell hosting docs sidebar/TOC   | `KEEP_LATERAL` | Layout container                 |
| `apps/web/src/layouts/RemoteLayout.tsx`                             | Live Presentations | Remote control layout                   | `KEEP_LATERAL` | Live-session layout              |
| `apps/web/src/layouts/StageLayout.tsx`                              | Live Presentations | Stage display layout                    | `KEEP_LATERAL` | Live-session layout              |
| `modules/live-presentations/src/presentation/RemoteControlView.tsx` | Live Presentations | Live remote controls & auxiliary drawer | `KEEP_LATERAL` | Live-session auxiliary control   |
| `modules/live-presentations/src/presentation/StageView.tsx`         | Live Presentations | Stage presentation view                 | `KEEP_LATERAL` | Live-session display             |
| `modules/live-presentations/src/presentation/AudienceView.tsx`      | Live Presentations | Audience view                           | `KEEP_LATERAL` | Live-session display             |

## 3. Existing Centered Dialogs & Modals (Already Centered)

| File                                                                               | Module             | Current Component          | Classification                |
| ---------------------------------------------------------------------------------- | ------------------ | -------------------------- | ----------------------------- |
| `apps/web/src/components/admin/AdminDialogSystem.tsx`                              | Admin Shell        | `Dialog` (`@meetstack/ui`) | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/admin/AdminSearchDialog.tsx`                              | Admin Shell        | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/docs/DocsSearchDialog.tsx`                                | Docs               | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/GlobalLoginModal.tsx`                                     | Auth               | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/ModuleManagerView.tsx`                                    | Module Manager     | Hosts `ModuleConfigSheet`  | `MIGRATE` (caller update)     |
| `apps/web/src/components/quick-settings/ChangePasswordDialog.tsx`                  | Quick Settings     | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/quick-settings/LanguagePreferencesDialog.tsx`             | Quick Settings     | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/quick-settings/UserProfileDialog.tsx`                     | Quick Settings     | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/panels/AuditLogPanel.tsx`                        | Settings           | `Dialog` / `AdminDialog`   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/panels/InfrastructureCenterPanel.tsx`            | Settings           | `Dialog` / `AdminDialog`   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/RoleEditorView.tsx`                              | Settings / RBAC    | `AdminDialog` / inline     | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/RolesAdminPanel.tsx`                             | Settings / RBAC    | `AdminDialog`              | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/UsersAdminPanel.tsx`                             | Settings / Users   | `AdminDialog`              | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/settings/users/UsersAdminDialogs.tsx`                     | Settings / Users   | `AdminDialog`              | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/sidebar/SidebarLoginDialog.tsx`                           | Auth               | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `apps/web/src/components/theme-studio/ThemeStudioDialog.tsx`                       | Theme Studio       | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/crm/src/presentation/CrmActions.tsx`                                      | CRM                | `Dialog` / overlays        | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-interactions/src/presentation/QuizDashboard.tsx`                     | Live Quiz          | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-interactions/src/presentation/QuizPreviewModal.tsx`                  | Live Quiz          | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-presentations/src/presentation/PresentationCreateModal.tsx`          | Live Presentations | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-presentations/src/presentation/remote-control/RemoteAuthDialog.tsx`  | Live Presentations | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-presentations/src/presentation/remote-control/RemoteHelpDialog.tsx`  | Live Presentations | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-presentations/src/presentation/remote-control/RemoteLinksDialog.tsx` | Live Presentations | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-presentations/src/presentation/remote-control/RemoteQaDialog.tsx`    | Live Presentations | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-raffle/src/presentation/sorteio/AdditionalDrawModal.tsx`             | Live Raffle        | `Dialog`                   | `KEEP_MODAL_OR_ALIGN`         |
| `modules/live-raffle/src/presentation/sorteio/DrawVisuals.tsx`                     | Live Raffle        | Fullscreen overlay         | `KEEP_LATERAL` (stage visual) |
| `modules/live-raffle/src/presentation/sorteio/OrganizerScreen.tsx`                 | Live Raffle        | Organizer view             | `KEEP_MODAL_OR_ALIGN`         |

## 4. Summary

- **Total right-side `Sheet` drawers identified:** 4
  - 1 in `apps/web` (`ModuleConfigSheet.tsx`)
  - 1 in `modules/live-presentations` (`DeckPreparationView.tsx`)
  - 2 in `modules/live-interactions` (`WordCloudDashboard.tsx`, `WordCloudBuilder.tsx`)
- **All 4 are classified `MIGRATE`.**
- Navigation sidebars and live-session controls remain lateral (`KEEP_LATERAL`).
