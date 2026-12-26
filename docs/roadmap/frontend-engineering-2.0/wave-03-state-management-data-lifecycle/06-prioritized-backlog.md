# 06 — Prioritized Backlog (Wave 3)

| Priority | Item | Target Files | Problem / Debt |
| :--- | :--- | :--- | :--- |
| **P0** | Serialized polling helper with `AbortController` & unmount cancellation | Shared helper + `MascotRacerStageView`, `MascotRacerParticipantView`, `WordCloud*`, `QuizSessionLobby`, `Interaction*` | TD-07: out-of-order responses, leaked in-flight fetches |
| **P0** | Deduplicate bootstrap `/api/auth/me` & gate authenticated fetches | `CapabilitiesContext`, `UserPreferencesContext`, `WorkspaceSettingsContext` | 8 offline 401/404 console errors; 3× duplicate `/api/auth/me` |
| **P1** | Isolate 500ms clocks from root view state | `MascotRacerShell`, `MascotRacerStageView`, `MascotRacerParticipantView` | 2 Hz root re-renders |
| **P1** | Split broad Context values / memoized selector hooks | `UserPreferencesContext` (647 LOC), `CapabilitiesContext` (256 LOC) | Unnecessary shell re-renders |
| **P2** | Standardize offline / local-unavailable banner state | `apps/web/src/components/` | Consistent UX when local API is unreachable |
| **P2** | Add monotonic sequence guard for realtime + fallback polling | `useQuizRealtime.ts` | Prevent stale fallback overwrite of Socket.IO updates |
