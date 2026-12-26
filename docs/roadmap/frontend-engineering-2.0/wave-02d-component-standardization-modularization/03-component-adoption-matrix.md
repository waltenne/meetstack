# 03 — Component Adoption Matrix (Wave 2D)

Classifications:
- **CANONICAL**: Standardized implementation.
- **ADOPTED**: Consumes the canonical shared component.
- **DUPLICATED**: Duplicate responsibility; consolidate onto canonical.
- **MIGRATE**: Should adopt a canonical shared component.
- **EXTRACT**: Candidate for extraction into shared/domain component.
- **DOMAIN_SPECIFIC**: Shared within a single domain.
- **FEATURE_SPECIFIC**: Exclusive to one feature (justified).
- **DEPRECATED**: Candidate for safe removal after zero consumers.
- **JUSTIFIED_EXCEPTION**: Explicit exception documented with rationale.

> Reproducible metrics command: `node scripts/ci/wave2d-metrics.mjs` (supports `--json`).

| Module / Screen | Component / Family | Baseline Classification | Canonical Target | Wave 2D Action | Status |
| :-------------- | :----------------- | :---------------------- | :--------------- | :------------- | :----- |
| `packages/ui` | `Button`, `Input`, `Textarea`, `Select`, `Switch`, `Tabs`, `Dialog`, `Table`, `Badge`, `StatusBadge`, `Card`, `Progress`, `Separator`, `Skeleton`, `EmptyState`, `ErrorState`, `Toast` | `CANONICAL` | `@meetstack/ui` | Fix `Toast` 390px/aria-live, add `FormField`, add DOM interaction tests | Planned |
| `packages/ui` | `ParticipantCounter`, `PresentationTimer` | `EXTRACT` (unexported) | `@meetstack/ui` | Export from `index.ts` and adopt in modules | Planned |
| `packages/ui` | `AlertDialog`, `Sheet`, `CreateResourceDialog`, `ShareSessionDialog` | `CANONICAL` (a11y gap) | `@meetstack/ui` | Add focus trap, focus restoration, scroll lock, unique IDs | Planned |
| `apps/web` / Shell | `Sidebar`, `Header`, `AdminHeader`, `DocsHeader` | `MIGRATE` / `EXTRACT` | `@meetstack/ui` + Domain A nav | Decompose `Sidebar`; migrate raw buttons/inputs | Planned |
| `apps/web` / Auth | `AuthenticationGate`, `FeatureGuard`, `AccessNotice`, `GlobalLoginModal`, `MustChangePasswordGate` | `MIGRATE` / `DUPLICATED` | `@meetstack/ui` (`EmptyState`/`ErrorState`/`Skeleton`) + `CapabilitiesContext` | Consolidate auth states; remove duplicate `/api/me` probes | Planned |
| `apps/web` / Profile | `UserAccountMenu` | `CANONICAL` (Domain A) | `UserAccountMenu` | Keep canonical | Planned |
| `apps/web` / Profile | `ProfileDropdown`, `AuthCompactUser` | `DEPRECATED` | `UserAccountMenu` + `CapabilitiesContext` | Retire after verifying zero remaining consumers | Planned |
| `apps/web` / Quick Settings | `AccentColorDialog`, `AppearancePreferencesDialog` | `DEPRECATED` | `ThemeStudioDialog` | Retire if unused or keep thin re-export only if external | Planned |
| `apps/web` / Admin | `UsersAdminPanel`, `RolesAdminPanel`, `RoleEditorView`, `SettingsView`, `SettingsPersonalPanels`, `DataRecoveryPanel` | `MIGRATE` | `@meetstack/ui` (`Table`, `Select`, `Button`, `Input`, `Switch`, `FormField`) + `SettingsPrimitives` | Decompose monoliths; adopt `Table`, `Select`, `FormField` | Planned |
| `apps/web` / Modules | `ModuleManagerView`, `ModuleOverviewTab`, `ModuleDomainTab`, `ModuleConfigSheet` | `MIGRATE` | `@meetstack/ui` (`Select`, `StatusBadge`, `Skeleton`) | Decompose `ModuleConfigSheet`; delete `FilterSelect` | Planned |
| `apps/web` / Theme Studio | `ThemeStudioDialog`, `ThemePreview` | `MIGRATE` | `@meetstack/ui` | Decompose tabs; fix dark custom-accent `--color-button-text` | Planned |
| `apps/web` / Home & Docs | `WorkspaceHome`, `CatalogView`, `Docs*` | `MIGRATE` | `@meetstack/ui` (`StatusBadge`, `Skeleton`, `Dialog`) | Adopt canonical primitives | Planned |
| `modules/crm` | `CrmShell` (2,440 LOC) | `MIGRATE` | `@meetstack/ui` (`Button`, `Input`, `Select`, `Textarea`, `Dialog`, `StatusBadge`, `Toast`, `FormField`) | Decompose into 7 tab views + modals; adopt `@meetstack/ui` | Planned |
| `modules/live-presentations` | `PresentationLibrary`, `DeckPreparationView` | `CANONICAL` / `MIGRATE` | `@meetstack/ui` (`EngagementCatalog*`, `StudioShell`) | Decompose `DeckPreparationView`; replace remaining raw controls | Planned |
| `modules/live-presentations` | `PresentationCreateModal` | `MIGRATE` | `@meetstack/ui` (`Dialog`, `Tabs`, `Progress`) | Replace hand-rolled overlay with `Dialog`; split 3 import tabs | Planned |
| `modules/live-presentations` | `RemoteControlView`, `StageView`, `AudienceView` | `MIGRATE` | `@meetstack/ui` (`Button`, `StatusBadge`, `PresentationTimer`, `ParticipantCounter`) | Decompose presentational subpanels; keep realtime/WS core untouched | Planned |
| `modules/live-presentations` | `DeckManager` (663 LOC) | `DEPRECATED` | `PresentationLibrary` + `DeckPreparationView` | Remove safely (0 consumers) | Planned |
| `modules/live-presentations` | `AudienceWelcomeScreen`, `SlidevRenderer` | `FEATURE-SPECIFIC` | Keep in module | Preserve clean boundaries | Planned |
| `modules/live-interactions` | `WordCloudDashboard`, `WordCloudBuilder`, `EngagementAccess` | `CANONICAL` (module) | `@meetstack/ui` | Minor cleanup (`Toast`, i18n, lift builder blocks) | Planned |
| `modules/live-interactions` | `QuizSettingsPanel`, `QuizDashboard`, `QuizBuilder`, `QuizPreviewModal` | `MIGRATE` / `DUPLICATED` | `@meetstack/ui` (`Switch`, `Select`, `Dialog`, `EngagementCatalog*`, `Toast`) | Decompose monoliths; replace `InspectorSwitch`/`SettingSwitch` with `Switch` | Planned |
| `modules/live-interactions` | `QuizControlRoom`, `QuizStageView`, `QuizParticipantView`, `InteractionsShell` | `MIGRATE` | `@meetstack/ui` (`Button`, `StatusBadge`, `AlertDialog`, `usePublicOrigin`) | Decompose presentational subviews; remove local `usePublicOrigin.ts` | Planned |
| `modules/live-interactions` | `WordCloudVisualization`, `CinematicPodium*` | `FEATURE-SPECIFIC` | Keep in module | Preserve bespoke SVG/3D experiences | Planned |
| `modules/live-raffle` | `RaffleShell`, `DrawStudioView` | `CANONICAL` / `MIGRATE` | `@meetstack/ui` (`Select`, `EngagementCatalog*`, `StudioShell`) | Replace raw `<select>`; extract subviews | Planned |
| `modules/live-raffle` | `SorteioScreens` (2,080 LOC), `HostPanel`, `StagePanel` | `MIGRATE` / `DUPLICATED` | `@meetstack/ui` (`Button`, `Input`, `Dialog`, `Toast`, `ParticipantCounter`) | Split `SorteioScreens` into focused files; adopt `@meetstack/ui` | Planned |
| `modules/mascot-racer` | `MascotRacerShell`, `MascotRacerParticipantView`, `MascotRacerThreeCanvas` | `MIGRATE` / `FEATURE-SPECIFIC` | `@meetstack/ui` (`Select`, `Button`, `EmptyState`, `ErrorState`) | Split `MascotRacerThreeCanvas` (7 internal components) & decompose shell/participant; preserve 3D/2D game | Planned |
