# 01 — State Management Inventory (Wave 3 Discovery)

- **Branch:** `refactor/frontend-state-management-lifecycle`
- **Base SHA:** `1b049c0` (frozen Wave 2D local freeze; production fix `939f8b2`, base certified `fa84eb6`)
- **External state/cache libraries:** None (no TanStack Query, Zustand, Redux, or SWR).

## Global React Contexts (`apps/web/src/context/`)

| Context                     | File                           |       LOC | Primary Responsibility                                                                           |
| :-------------------------- | :----------------------------- | --------: | :----------------------------------------------------------------------------------------------- |
| `CapabilitiesProvider`      | `CapabilitiesContext.tsx`      |       256 | Auth status, `/api/auth/me`, `/api/auth/me/permissions`, `/api/me/capabilities`, `setStudioCsrf` |
| `ThemeProvider`             | `ThemeContext.tsx`             |       190 | Theme family (6 families) & light/dark mode                                                      |
| `UserPreferencesProvider`   | `UserPreferencesContext.tsx`   |       647 | User appearance, density, accent, preferences sync                                               |
| `UserQuickSettingsProvider` | `UserQuickSettingsContext.tsx` |       167 | Quick settings dialog state (pre-existing import cycle noted in Wave 2D Audit #1)                |
| `WorkspaceSettingsProvider` | `WorkspaceSettingsContext.tsx` |       218 | Workspace-level configuration & branding                                                         |
| **Total**                   | **5 Contexts**                 | **1,478** | Nested in `apps/web/src/App.tsx`                                                                 |

## Module & Realtime State

- **Live Interactions:** Local component state + `useQuizRealtime.ts` + polling fallbacks (`QuizSessionLobby`, `QuizControlRoom`, `QuizStageView`, `QuizParticipantView`, `WordCloud*`, `Interaction*`).
- **Live Presentations:** Local component state + Socket.IO (`StageView`, `RemoteControlView`, `AsyncImportJobsPanel`).
- **Mascot Racer:** Local component state + dual `setInterval` (state polling + 500ms clock) in `MascotRacerShell`, `MascotRacerStageView`, `MascotRacerParticipantView`, `PixelMascotSprite`.
- **Live Raffle:** Local component state + timer in `HostPanel`.
- **Socket.IO listeners:** 32 `socket.on(...)` occurrences across `apps/web/src/` and `modules/*/src/presentation/`.
- **`AbortController` usage:** Only **3** occurrences across `apps/web/src/` and `modules/*/src/presentation/`.
