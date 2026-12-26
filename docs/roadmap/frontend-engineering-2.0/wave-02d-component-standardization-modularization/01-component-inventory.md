# 01 — Component Inventory (Wave 2D Baseline)

Produced via 5 parallel read-only Facade discovery agents (`w2d-disc-web`, `w2d-disc-ui`, `w2d-disc-pres`, `w2d-disc-inter`, `w2d-disc-other`) inspecting `b85c1c31085a8ed1c96c465cb5f41a160ffdd99b`.

## Domain A — `apps/web/src` (90 impl files, 26,638 LOC)

| Component | Path | LOC | Responsibility | Reuse | Complexity |
| :-------- | :--- | --: | :------------- | :---- | :--------- |
| `App` | `App.tsx` | 811 | Root shell, routing, bootstrap status, session shell | Low | High |
| `Sidebar` | `components/Sidebar.tsx` | 1,032 | Main nav, tool registry, auth/guest panel, mobile drawer | Low | High |
| `Header` | `components/Header.tsx` | 128 | Main topbar (raw buttons) | Med | Low |
| `DashboardLayout` | `layouts/DashboardLayout.tsx` | 96 | Authenticated workspace shell wrapper | High | Low |
| `StageLayout` / `RemoteLayout` / `AudienceLayout` | `layouts/{Stage,Remote,Audience}Layout.tsx` | 15–17 | Isolated live experience wrappers | High | Low |
| `DocumentationLayout` / `AdministrationLayout` | `layouts/{Documentation,Administration}Layout.tsx` | 120 / 92 | Docs & Admin shells | Med | Low |
| `ErrorBoundary` | `components/ErrorBoundary.tsx` | 226 | `AppErrorBoundary` + `ModuleErrorBoundary` | High | Med |
| `InfrastructureStatus` | `components/InfrastructureStatus.tsx` | 249 | Health pill (`/health`) | Med | Low |
| `LanguageSelector` | `components/LanguageSelector.tsx` | 187 | Locale picker | High | Low |
| `WorkspaceHome` | `components/WorkspaceHome.tsx` | 389 | Discovery & authenticated workspace home + `OverviewStat` | Med | Med |
| `CatalogView` | `components/CatalogView.tsx` | 419 | Tool catalog | Med | Med |
| `AuthenticationGate` | `components/AuthenticationGate.tsx` | 73 | Auth gate card + `requestGlobalLogin()` | High | Low |
| `AccessNotice` | `components/AccessNotice.tsx` | 151 | `useAccessNotice` + no-permission/error states (probes `/api/me`) | Med | Med |
| `FeatureGuard` | `components/FeatureGuard.tsx` | 250 | `FeatureGuard`, `RouteFeatureBoundary`, `ToolAccessBoundary`, `UnavailableFeatureView` | High | Med |
| `GlobalLoginModal` | `components/GlobalLoginModal.tsx` | 211 | Global login dialog | Med | Med |
| `MustChangePasswordGate` | `components/MustChangePasswordGate.tsx` | 83 | Forced password-change gate | Med | Low |
| `InitialSetupWizard` | `components/InitialSetupWizard.tsx` | 383 | Bootstrap wizard (`/api/auth/bootstrap`) | Low | Med |
| `AuthCompactUser` / `ProfileDropdown` | `components/{AuthCompactUser,ProfileDropdown}.tsx` | 90 / 64 | Compact user/logout (duplicates `UserAccountMenu`) | Low | Low–Med |
| `UserAccountMenu` | `components/quick-settings/UserAccountMenu.tsx` | 369 | Canonical account dropdown | High | Med |
| `AdminHeader` / `AdminSidebar` / `AdminSearchDialog` | `components/admin/*` | 147 / 259 / 112 | Admin chrome & search | Med–High | Low–Med |
| `AdminDialogSystem` | `components/admin/AdminDialogSystem.tsx` | 181 | `AdminDialog*`, `AdminPageHeader`, `AdminStatCard` | High | Low |
| `ModuleManagerView` | `components/ModuleManagerView.tsx` | 422 | Module availability CRUD | Med | High |
| `ModuleOverviewTab` / `ModuleDomainTab` | `components/modules/*` | 459 / 473 | Module overview (`MetricCard`) & domain list (`FilterSelect`) | Med | Med |
| `ModuleConfigSheet` | `components/modules/ModuleConfigSheet.tsx` | 1,035 | Module config sheet (7 internal panels) | Med | High |
| `ModuleCriticalConfirmDialog` | `components/modules/ModuleCriticalConfirmDialog.tsx` | 104 | Critical module confirmation | High | Low |
| `SettingsView` | `components/SettingsView.tsx` | 573 | Settings category router | Low | High |
| `SettingsPrimitives` | `components/settings/SettingsPrimitives.tsx` | 300 | `SettingsScopeBadge`, `SettingsSaveIndicator`, `SettingsSection`, `SettingsRow`, `SettingsPagination` | High | Low |
| `SettingsPersonalPanels` | `components/settings/SettingsPersonalPanels.tsx` | 992 | 5 exported personal panels in 1 file | Med | Med |
| `UsersAdminPanel` | `components/settings/UsersAdminPanel.tsx` | 1,562 | Users table, create/edit, roles, sessions, confirms | Low | High |
| `RolesAdminPanel` / `RoleEditorView` | `components/settings/{RolesAdminPanel,RoleEditorView}.tsx` | 711 / 691 | Roles CRUD & permission matrix editor | Med | Med–High |
| `DataRecoveryPanel` | `components/settings/DataRecoveryPanel.tsx` | 515 | Data recovery admin panel | Low | Low |
| `ProfilePanel` / `ProfileForm` | `components/settings/{ProfilePanel,ProfileForm}.tsx` | 157 / 343 | Profile view & reusable form | High | Low |
| `ThemeStudioDialog` / `ThemePreview` | `components/theme-studio/*` | 1,062 / 720 | Theme Studio dialog & live preview | Med | Med–High |
| `AccentColorDialog` / `AppearancePreferencesDialog` | `components/quick-settings/*` | 19 / 18 | Deprecated thin wrappers over `ThemeStudioDialog` | Low | Low |
| `DocsHeader` / `DocsSidebar` / `DocsSearchDialog` | `components/docs/*` | 225 / 435 / ~110 | Documentation chrome & search | Med | Low–Med |

## Domain B — `packages/ui/src` (35 files, 4,014 LOC)

- **Primitives (19 files):** `Button` (61), `Badge` (36), `Card` (86), `Input` (25), `Textarea` (24), `Select` (34), `Tabs` (50), `Dialog` (130, Radix), `Table` (105), `Toast` (126), `Switch` (39), `Separator` (26), `Progress` (29), `Skeleton` (50, +`LoadingState`), `EmptyState` (41), `ErrorState` (41), `StatusBadge` (79), `MeetStackLogo` (72), `Confetti` (110).
- **Engagement & Compositions (11 files):** `SessionQRCode` (277), `SlideMarkdownRenderer` (458), `ParticipantCounter` (92, **unexported**), `PresentationTimer` (126, **unexported**), `engagement/AlertDialog` (98), `engagement/Sheet` (91), `engagement/EngagementDialogs` (281: `CreateResourceDialog`, `ShareSessionDialog`), `engagement/EngagementCatalog` (312), `engagement/StudioShell` (517), `engagement/StudioPreviewFrame` (99), `engagement/LiveExperienceShells` (339: `LiveControlRoomShell`, `StageShell`, `AudienceShell` — 0 consumers).
- **Helpers & Barrels (5 files):** `cn.ts` (6), `studio-fetch.ts` (22), `usePublicOrigin.ts` (100), `index.ts` (25), `engagement/index.ts` (7).
- **Import boundary check:** PASS — zero imports from `apps/web` or `modules/*`.

## Domain C — `modules/live-presentations/src` (33 impl files, 15,811 LOC + 1,735 CSS)

| Component | LOC | Responsibility | Reuse | Complexity |
| :-------- | --: | :------------- | :---- | :--------- |
| `PresentationShell` | 550 | Studio orchestrator, localStorage decks, socket link sync | Low | Med |
| `PresentationLibrary` | 582 | Deck catalog (already on `EngagementCatalog*`) | High | Low |
| `PresentationCreateModal` | 1,178 | File/link/Slidev import wizard (hand-rolled modal) | Med | High |
| `DeckPreparationView` | 1,168 | Deck editor, links, metrics sheet, preview (already on `StudioShell`) | Med | Med–High |
| `StageView` | 1,997 | Public projector: slides, QR, audience count, timer, poll, Q&A, pointer | Low | High |
| `AudienceView` | 1,927 | Participant mobile: join, reactions, Q&A, poll, shared links | Low | High |
| `RemoteControlView` | 2,437 | Presenter remote: playback, blackout, poll, Q&A mod, links, pointer, timer | Low | High |
| `DeckManager` | 663 | **LEGACY** standalone deck CRUD — **0 consumers** | Deprecate | Low |
| `AudienceWelcomeScreen` | 325 | Pure presentational pre-start welcome screen | High | Low |
| `AsyncImportJobsPanel` | 289 | Background import jobs list (polling) | Med | Low–Med |
| `SlidevRenderer` | 278 | Slidev iframe bridge | High | Med |

## Domain D — `modules/live-interactions/src` (54 impl files, 26,039 LOC + 169 CSS)

| Component | LOC | Responsibility | Reuse | Complexity |
| :-------- | --: | :------------- | :---- | :--------- |
| `InteractionsShell` | 1,083 | Unified Quiz + WordCloud router/home | Low | High |
| `QuizShell` / `WordCloudShell` | 123 / 99 | Tool-specific routers | Low | Low |
| `EngagementAccess` | 246 | Auth/permission gate (adopted Wave 2 `@meetstack/ui`) | High | Med |
| `QuizBuilder` | 2,074 | Quiz studio (hand-rolled layout, 5 question editors) | Low | High |
| `QuizSettingsPanel` | 1,493 | 7 settings tabs + `CinematicPodium` preview | Med | Med |
| `QuizPreviewModal` | 566 | Hand-rolled preview & validation modal | Med | Med |
| `QuizDashboard` | 1,402 | Quiz catalog + 4 hand-rolled modals + local toast | Low | High |
| `QuizSessionLobby` | 528 | Lobby with `SessionQRCode`, copy link, participant count | Med | Med |
| `QuizControlRoom` | 1,605 | Host live console, shortcuts, answer stats, participants, podium | Low | High |
| `QuizStageView` | 1,249 | Public stage (lobby/countdown/question/reveal/leaderboard/podium) | Low | High |
| `QuizParticipantView` | 1,023 | Mobile participant view | Low | High |
| `QuizResultsView` | 406 | Session analytics & export | Med | Med |
| `WordCloudDashboard` | 663 | Catalog on `EngagementCatalog*` (reference pattern) | Med | Med |
| `WordCloudBuilder` | 1,126 | Studio on `StudioShell` | Med | Med–High |
| `WordCloudControlRoom` | 551 | Host console (1.2s poll, QR, moderation) | Med | Med |
| `WordCloudStageView` / `ParticipantView` / `ResultsView` | 159 / 273 / 168 | Stage, participant, results | Low–Med | Low–Med |
| `WordCloudVisualization` | 495 | Pure SVG cloud/bar/list renderer (reused ×4) | High | Low |
| `Interaction{Remote,Stage,Audience}View` | 153 / 128 / 184 | Legacy quiz-lite views | Low | Med |
| `CinematicPodium*` + `WinnerOverlay` + `PodiumFallback2D` | 779 | 3D/2D podium renderer | Med | Low–Med |

## Domain E — `modules/crm`, `modules/live-raffle`, `modules/mascot-racer` (44 impl files, 17,838 LOC)

| Module | Component | LOC | Responsibility | Reuse | Complexity |
| :----- | :-------- | --: | :------------- | :---- | :--------- |
| CRM | `CrmShell` | 2,440 | 7 tabs + drawers/modals (0 `@meetstack/ui` imports) | Low | High |
| Raffle | `RaffleShell` | 614 | Catalog (`EngagementCatalog*`) + studio/live routing | Low | High |
| Raffle | `DrawStudioView` | 585 | Preview + inspector (`StudioShell`) | Med | Med |
| Raffle | `StagePanel` | 583 | Host lifecycle, QR (`qrcode.toDataURL`), `OrganizerScreen` | Low | High |
| Raffle | `HostPanel` | 629 | Create form + live control (0 `@meetstack/ui`) | Low | Med |
| Raffle | `ParticipantView` | 306 | Participant join & result | Med | Med |
| Raffle | `SorteioScreens` | 2,080 | 14 internal components (`Toast`, `CreateScreen`, `OrganizerScreen`, `AdditionalDrawModal`, `Entry/Drawing/WinnerStage`, `ParticipantCount`, `ParticipantScreen/Result`, `BouncingDrawName`, `NameCloud`, `FieldLabel`) | Med | Med–High |
| Mascot | `MascotRacerShell` | 1,993 | Dashboard, editor, live session control | Low | High |
| Mascot | `MascotRacerParticipantView` | 1,137 | Join, mascot picker, status screens | Low | High |
| Mascot | `MascotRacerStageView` | 470 | Stage renderer + `SessionQRCode` + HUD | Med | Med |
| Mascot | `MascotRacerThreeCanvas` | 1,391 | 7 internal Three.js components | Med | Med |
| Mascot | `MascotRacerRenderer` / `RaceCanvas` / `PixelMascotSprite` | 123 / 253 / 97 | WebGL/2D fallback & pixel sprite | High | Low–Med |
