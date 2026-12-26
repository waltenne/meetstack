# 10 — Final Polling & Timer Inventory (Wave 3)

## Migrated to `createSerializedPoller` + `AbortSignal` (10 Sites)

| File | Interval | Classification | Status |
| :--- | :--- | :--- | :--- |
| `apps/web/src/components/InfrastructureStatus.tsx` | 10000ms | HTTP Polling (health) | **Migrated** (`maxBackoffMs: 60000`) |
| `modules/live-interactions/src/presentation/useQuizRealtime.ts` | 2500ms | HTTP Polling Fallback (realtime) | **Migrated** (`createSerializedPoller` + `createVersionGuard`) |
| `modules/live-interactions/src/presentation/QuizSessionLobby.tsx` | 1500ms | HTTP Polling (lobby state) | **Migrated** (`maxBackoffMs: 6000`) |
| `modules/live-interactions/src/presentation/WordCloudControlRoom.tsx` | 1200ms | HTTP Polling (host state) | **Migrated** (`maxBackoffMs: 5000`) |
| `modules/live-interactions/src/presentation/WordCloudStageView.tsx` | 1200ms | HTTP Polling (stage state) | **Migrated** (`maxBackoffMs: 5000`) |
| `modules/live-interactions/src/presentation/WordCloudParticipantView.tsx` | 1500ms | HTTP Polling (participant state) | **Migrated** (`maxBackoffMs: 6000`) |
| `modules/live-interactions/src/presentation/InteractionAudienceView.tsx` | 1500ms | HTTP Polling (audience state) | **Migrated** (`maxBackoffMs: 6000`) |
| `modules/live-interactions/src/presentation/InteractionStageView.tsx` | 1500ms | HTTP Polling (stage state) | **Migrated** (`maxBackoffMs: 6000`) |
| `modules/live-interactions/src/presentation/InteractionRemoteView.tsx` | 2000ms | HTTP Polling (remote state) | **Migrated** (`maxBackoffMs: 8000`) |
| `modules/mascot-racer/src/presentation/MascotRacerStageView.tsx` | 1000ms | HTTP Polling (race stage) | **Migrated** (`AbortSignal` + `maxBackoffMs: 5000`) |
| `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx` | 1200ms | HTTP Polling (race participant) | **Migrated** (`maxBackoffMs: 6000`) |

## Intentionally Preserved (Non-HTTP / Clock / Animation / Audio)

- **Clocks & Timers:** `QuizParticipantView.tsx:109`, `QuizStageView.tsx:128`, `QuizControlRoom.tsx:139`, `StageView.tsx:341`, `RemoteControlView.tsx:294`, `HostPanel.tsx:128` — local presentation timers (no HTTP requests).
- **Audio / Sprite Animations:** `stage-audio-engine.ts:287` (Web Audio BGM), `PixelMascotSprite.tsx:70` (sprite frame animation).
- **Leaf Clock Ready:** `RaceClock.tsx` created for progressive replacement of 500ms clocks in Mascot Racer views.
- **Deferred (low-priority / separate package):** `AsyncImportJobsPanel.tsx:89`, `MascotRacerShell.tsx:295`, `EngagementAccess.tsx:111` (60s), `InfrastructureCenterPanel.tsx:82`.
