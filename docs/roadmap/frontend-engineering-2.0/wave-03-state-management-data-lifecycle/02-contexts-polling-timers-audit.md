# 02 — Contexts, Polling, Timers & Subscriptions Audit

## Summary Counts (`1b049c0`)

- **React Contexts:** 5 (`1,478 LOC` total)
- **`setInterval` sites:** **28** across `apps/web/src/` and `modules/*/src/presentation/`
- **Socket.IO `socket.on(...)` sites:** **32**
- **`AbortController` sites:** **3**

## Key Polling & Timer Findings

### High-frequency Clocks (500ms — top-level re-renders)

- `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx:162` — `setNowMs(Date.now())` every 500ms
- `modules/mascot-racer/src/presentation/MascotRacerShell.tsx:229` — `setNowMs(Date.now())` every 500ms
- `modules/mascot-racer/src/presentation/MascotRacerStageView.tsx:58` — `setNowMs(Date.now())` every 500ms

### Short-interval HTTP Polling (1000ms–2000ms)

- `modules/mascot-racer/src/presentation/MascotRacerStageView.tsx:53` — `fetchState()` every 1000ms
- `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx:157` — `fetchState()` every 1200ms
- `modules/live-interactions/src/presentation/WordCloudControlRoom.tsx:74` — `refresh()` every 1200ms
- `modules/live-interactions/src/presentation/WordCloudStageView.tsx:41` — `poll()` every 1200ms
- `modules/live-interactions/src/presentation/WordCloudParticipantView.tsx:48` — `poll()` every 1500ms
- `modules/live-interactions/src/presentation/InteractionAudienceView.tsx:26` — `load()` every 1500ms
- `modules/live-interactions/src/presentation/InteractionStageView.tsx:21` — `load()` every 1500ms
- `modules/live-interactions/src/presentation/QuizSessionLobby.tsx:75` — `getHostState()` every 1500ms
- `modules/live-interactions/src/presentation/InteractionRemoteView.tsx:28` — `refresh()` every 2000ms

### Medium/Long-interval Polling & Clocks

- `apps/web/src/components/InfrastructureStatus.tsx:54` — `fetchHealth` every 10000ms
- `modules/live-interactions/src/presentation/EngagementAccess.tsx:111` — `refresh` every 60000ms
- `modules/live-presentations/src/presentation/StageView.tsx:341` — clock 1000ms
- `modules/live-presentations/src/presentation/RemoteControlView.tsx:294` — clock 1000ms

### Broad Contexts

- `UserPreferencesContext.tsx` (647 LOC) and `CapabilitiesContext.tsx` (256 LOC) expose wide context objects where any field update can re-render large subtrees of the shell.
