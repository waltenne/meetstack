# 10 — Final Polling & Timer Inventory (Wave 3)

## Migrated to `createSerializedPoller` + `AbortSignal` (14 Sites)

| File | Interval | Classification | Status |
| :--- | :--- | :--- | :--- |
| `apps/web/src/components/InfrastructureStatus.tsx` | 10000ms | HTTP Polling (health) | **Migrated** (`maxBackoffMs: 60000`) |
| `apps/web/src/components/settings/panels/InfrastructureCenterPanel.tsx` | 30000ms | HTTP Polling (infra status) | **Migrated** (`maxBackoffMs: 120000`) |
| `modules/live-presentations/src/presentation/AsyncImportJobsPanel.tsx` | 1500ms | HTTP Polling (import jobs) | **Migrated** (`maxBackoffMs: 6000`) |
| `modules/mascot-racer/src/presentation/MascotRacerShell.tsx` | 1000ms | HTTP Polling (race admin) | **Migrated** (`AbortSignal` + `maxBackoffMs: 5000`) |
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
- **Removed 500ms Root Clock Ticks (3 sites):** `MascotRacerShell.tsx:229`, `MascotRacerStageView.tsx:58`, `MascotRacerParticipantView.tsx:162` — removed root `setNowMs(Date.now())` intervals (0 root re-renders per tick); isolated clock logic in `RaceClock.tsx`.
- **Justified Exception (1 site):** `EngagementAccess.tsx:111` (60000ms session check) — already guarded by monotonic `generation` counter, `document.hidden` check, and `window` focus/visibility/auth-session listeners. Low frequency (1 req/min) with full cleanup on unmount.
