# 02 — Duplication Analysis (Wave 2D Baseline)

## 1. `@meetstack/ui` Adoption Gaps vs Raw HTML

Across all 5 domains, `@meetstack/ui` primitives exist but are bypassed at scale:

| Primitive                                                 | Status in `@meetstack/ui`                   | Raw HTML / Hand-Rolled Instances Found                                                                                                                                                             |
| :-------------------------------------------------------- | :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                  | Canonical                                   | ~526 raw `<button>` (`apps/web` 119, `live-interactions` ~200, `live-presentations` 112, `crm`/`raffle`/`mascot` 95)                                                                               |
| `Input` / `Textarea`                                      | Canonical                                   | ~123 raw `<input>`/`<textarea>` across `apps/web`, `crm` (32), `live-interactions` (~40), `live-presentations` (23), `raffle`                                                                      |
| `Select`                                                  | Canonical (**0 consumers**)                 | ~55 raw `<select>` (`apps/web` 17, `live-interactions` 22, `crm`/`raffle`/`mascot` 16)                                                                                                             |
| `Table`                                                   | Canonical (**0 consumers**)                 | Raw `<table>` in `UsersAdminPanel`, `PermissionMatrixView`, `ThemePreview`, `QuizDashboard`                                                                                                        |
| `Switch`                                                  | Canonical                                   | Hand-rolled `InspectorSwitch` (`QuizBuilder`), `SettingSwitch` (`QuizSettingsPanel`), toggles in CRM/Raffle                                                                                        |
| `Dialog` / `AlertDialog`                                  | Canonical (Radix / Engagement)              | 12+ hand-rolled `fixed inset-0` modals (`PresentationCreateModal`, `QuizPreviewModal`, `QuizDashboard` ×4, `QuizControlRoom`, `AdditionalDrawModal`, CRM modals/drawers)                           |
| `StatusBadge`                                             | Canonical (**0 consumers**)                 | 8+ ad-hoc status maps (`InteractionsShell`, `QuizControlRoom`, `QuizDashboard`, `WordCloudDashboard`, `AudienceView`, `AudienceWelcomeScreen`, `DeckManager`, CRM pills)                           |
| `EmptyState` / `ErrorState` / `Skeleton` / `LoadingState` | Canonical (only `EngagementAccess` uses)    | Repeated hand-rolled centered cards & `Loader2` spinners across every domain                                                                                                                       |
| `Toast`                                                   | Canonical (**0 consumers**)                 | 4 separate local toast implementations (`UserQuickSettingsContext`, `QuizDashboard`, `WordCloudDashboard`, `SorteioScreens.Toast`, `CrmShell`)                                                     |
| `ParticipantCounter` / `PresentationTimer`                | **Orphaned (not exported from `index.ts`)** | `fmtTime+pad` verbatim duplicate in `StageView` & `RemoteControlView`; `ParticipantCount` in `SorteioScreens`; raw counters in `StageView`, `DeckPreparationView`, `HostPanel`, `MascotRacerShell` |

## 2. Exact & Semantic Duplications

1. **Auth/Identity Fetching (`apps/web`):** `/api/me` probed independently in `AccessNotice`, `AuthCompactUser`, `ProfileDropdown`, and `Sidebar`; `/api/auth/me` in `CapabilitiesContext`, `WorkspaceHome`, `AccessControlToggle`. `CapabilitiesContext` already owns `authUser`/`authPermissions`.
2. **Profile Entry (`apps/web`):** `ProfileDropdown` (64), `AuthCompactUser.ProfileDropdownCompact`, and `UserAccountMenu` (369, canonical).
3. **`ADMIN_HEADERS` (`apps/web`):** Redefined in 5 files despite `components/settings/panels/shared.ts` exporting it.
4. **Deprecated Dialog Wrappers (`apps/web`):** `AccentColorDialog` (19 LOC) and `AppearancePreferencesDialog` (18 LOC) are thin wrappers over `ThemeStudioDialog`.
5. **Legacy Unused Component (`live-presentations`):** `DeckManager.tsx` (663 LOC) has **0 consumers** anywhere in the repo.
6. **Local `usePublicOrigin` (`live-interactions`):** 35 LOC local copy without cache/retry/isPublic, duplicating `@meetstack/ui`'s 100 LOC `usePublicOrigin`.
7. **QR Rendering:** `SessionQRCode` used by `MascotRacer` and `Quiz`/`WordCloud`, bypassed by `live-raffle/StagePanel` (`qrcode.toDataURL`) and `live-presentations/StageView` (`qrcode` + `dangerouslySetInnerHTML`).
8. **Catalog & Studio Shells:** `WordCloudDashboard`/`PresentationLibrary`/`RaffleShell` use `EngagementCatalog*`; `QuizDashboard` (1,402 LOC) hand-rolls everything. `WordCloudBuilder`/`DeckPreparationView`/`DrawStudioView` use `StudioShell`; `QuizBuilder` (2,074 LOC) hand-rolls everything.

## 3. Monoliths >= 1,000 LOC (27 Total: 22 `.tsx` Components + 5 `.ts` Services/Clients)

Reconciliation between the **27 files >= 1,000 LOC** and the **22 pending component monoliths**:

- **22 `.tsx` UI components** (listed below) are in scope for Wave 2D responsibility-driven decomposition.
- **5 `.ts` application services / API clients** (out of scope for UI component modularization; tracked for Wave 3+ backend/client architecture):
  1. `modules/live-interactions/src/application/quiz-session-service.ts` (2,625 LOC)
  2. `modules/mascot-racer/src/application/mascot-racer-service.ts` (1,689 LOC)
  3. `modules/live-interactions/src/application/word-cloud-service.ts` (1,556 LOC)
  4. `modules/live-presentations/src/application/live-presentation-service.ts` (1,350 LOC)
  5. `modules/live-presentations/src/presentation/client.ts` (1,321 LOC)

Measured reproducibly via `node scripts/ci/wave2d-metrics.mjs` (current HEAD `39cb92b`: 251 impl files, 89,755 TS/TSX LOC, 2,781 CSS LOC, 51 files >= 500 LOC, 27 files >= 1,000 LOC; dist entry CSS `198,256 bytes raw`, 3 CSS chunks / `224,252 bytes`, 185 JS chunks / `9,783,107 bytes`).

| Rank | Component                        | Module               |   LOC | Primary Decomposition Axis                                 |
| ---: | :------------------------------- | :------------------- | ----: | :--------------------------------------------------------- |
|    1 | `CrmShell.tsx`                   | `crm`                | 2,440 | 7 tab views + modals + shared `FormField`                  |
|    2 | `RemoteControlView.tsx`          | `live-presentations` | 2,437 | QA moderation, links, playback, pointer, timer             |
|    3 | `SorteioScreens.tsx`             | `live-raffle`        | 2,080 | Split 14 internal components into files                    |
|    4 | `QuizBuilder.tsx`                | `live-interactions`  | 2,074 | Header, question list, per-type editors, inspector         |
|    5 | `StageView.tsx`                  | `live-presentations` | 1,997 | QR panel, poll overlay, QA display, notes, toolbar         |
|    6 | `MascotRacerShell.tsx`           | `mascot-racer`       | 1,993 | Dashboard, editor form, session control                    |
|    7 | `AudienceView.tsx`               | `live-presentations` | 1,927 | Reaction bar, QA composer/lists, poll card, links          |
|    8 | `QuizControlRoom.tsx`            | `live-interactions`  | 1,605 | Header, action bar, stats, participants, podium            |
|    9 | `UsersAdminPanel.tsx`            | `apps/web`           | 1,562 | Table, create/edit forms, actions menu, confirms           |
|   10 | `QuizSettingsPanel.tsx`          | `live-interactions`  | 1,493 | 7 category tab components + `Switch`                       |
|   11 | `QuizDashboard.tsx`              | `live-interactions`  | 1,402 | Migrate to `EngagementCatalog*` + `Dialog`/`Toast`         |
|   12 | `MascotRacerThreeCanvas.tsx`     | `mascot-racer`       | 1,391 | Split 7 internal Three.js components into files            |
|   13 | `QuizStageView.tsx`              | `live-interactions`  | 1,249 | Phase scenes (lobby/countdown/question/reveal/leaderboard) |
|   14 | `PresentationCreateModal.tsx`    | `live-presentations` | 1,178 | `Dialog` + File/Link/Slidev import tabs                    |
|   15 | `DeckPreparationView.tsx`        | `live-presentations` | 1,168 | Slide editor, links editor, metrics sheet, preview         |
|   16 | `MascotRacerParticipantView.tsx` | `mascot-racer`       | 1,137 | Join form, mascot picker, status screens                   |
|   17 | `WordCloudBuilder.tsx`           | `live-interactions`  | 1,126 | Lift sidebar/canvas/inspector blocks                       |
|   18 | `InteractionsShell.tsx`          | `live-interactions`  | 1,083 | Home overview + quick-create                               |
|   19 | `ThemeStudioDialog.tsx`          | `apps/web`           | 1,062 | Themes/Colors/Density tabs + preview pane                  |
|   20 | `ModuleConfigSheet.tsx`          | `apps/web`           | 1,035 | Extract 7 internal panels to files                         |
|   21 | `Sidebar.tsx`                    | `apps/web`           | 1,032 | Nav sections, mobile drawer, guest auth, route registry    |
|   22 | `QuizParticipantView.tsx`        | `live-interactions`  | 1,023 | Join form, answer forms, feedback banner                   |

## 4. Wave 2 Residuals Confirmed in `packages/ui`

- `Toast.tsx`: `warning` has `role="alert"` + `aria-live="polite"` conflict; `ToastContainer` (`w-full max-w-sm right-4`) overflows 390px viewports by ~10px.
- Hand-rolled modals (`AlertDialog`, `Sheet`, `CreateResourceDialog`, `ShareSessionDialog`): lack focus trap, focus restoration, scroll lock, and unique ARIA IDs.
- `ParticipantCounter.tsx` and `PresentationTimer.tsx`: implemented but omitted from `packages/ui/src/index.ts`.
- `packages/ui` tests: SSR `renderToStaticMarkup` only — no DOM interaction tests yet.
