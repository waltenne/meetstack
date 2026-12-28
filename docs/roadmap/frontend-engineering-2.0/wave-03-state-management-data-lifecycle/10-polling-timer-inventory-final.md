# 10 — Final Polling & Timer Inventory (Wave 3)

Baseline `1b049c0` contained **28** `setInterval` occurrences across `apps/web/src` and `modules/*/src/presentation`. Candidate `ae6eb6b` reduces raw `setInterval` occurrences to **12** (all non-HTTP, isolated leaf clock, or verified exception).

## Migrated to `createSerializedPoller` + `AbortSignal` (14 Sites)

| File                                                                         | Interval | Classification                   | Status                                                         |
| :--------------------------------------------------------------------------- | :------- | :------------------------------- | :------------------------------------------------------------- |
| `apps/web/src/components/InfrastructureStatus.tsx:54`                        | 10000ms  | HTTP Polling (health)            | **Migrated** (`maxBackoffMs: 60000`)                           |
| `apps/web/src/components/settings/panels/InfrastructureCenterPanel.tsx:82`   | 30000ms  | HTTP Polling (infra status)      | **Migrated** (`maxBackoffMs: 120000`)                          |
| `modules/live-presentations/src/presentation/AsyncImportJobsPanel.tsx:89`    | 1500ms   | HTTP Polling (import jobs)       | **Migrated** (`maxBackoffMs: 6000`)                            |
| `modules/mascot-racer/src/presentation/MascotRacerShell.tsx:295`             | 1000ms   | HTTP Polling (race admin)        | **Migrated** (`signal` + `maxBackoffMs: 5000`)                 |
| `modules/live-interactions/src/presentation/useQuizRealtime.ts:103`          | 2500ms   | HTTP Polling Fallback (realtime) | **Migrated** (`createSerializedPoller` + `createVersionGuard`) |
| `modules/live-interactions/src/presentation/QuizSessionLobby.tsx:75`         | 1500ms   | HTTP Polling (lobby state)       | **Migrated** (`maxBackoffMs: 6000`)                            |
| `modules/live-interactions/src/presentation/WordCloudControlRoom.tsx:74`     | 1200ms   | HTTP Polling (host state)        | **Migrated** (`maxBackoffMs: 5000`)                            |
| `modules/live-interactions/src/presentation/WordCloudStageView.tsx:41`       | 1200ms   | HTTP Polling (stage state)       | **Migrated** (`maxBackoffMs: 5000`)                            |
| `modules/live-interactions/src/presentation/WordCloudParticipantView.tsx:48` | 1500ms   | HTTP Polling (participant state) | **Migrated** (`maxBackoffMs: 6000`)                            |
| `modules/live-interactions/src/presentation/InteractionAudienceView.tsx:26`  | 1500ms   | HTTP Polling (audience state)    | **Migrated** (`maxBackoffMs: 6000`)                            |
| `modules/live-interactions/src/presentation/InteractionStageView.tsx:21`     | 1500ms   | HTTP Polling (stage state)       | **Migrated** (`maxBackoffMs: 6000`)                            |
| `modules/live-interactions/src/presentation/InteractionRemoteView.tsx:28`    | 2000ms   | HTTP Polling (remote state)      | **Migrated** (`maxBackoffMs: 8000`)                            |
| `modules/mascot-racer/src/presentation/MascotRacerStageView.tsx:53`          | 1000ms   | HTTP Polling (race stage)        | **Migrated** (`signal` + `maxBackoffMs: 5000`)                 |
| `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx:157`   | 1200ms   | HTTP Polling (race participant)  | **Migrated** (`maxBackoffMs: 6000`)                            |

## Removed 500ms Root Clock Ticks → Isolated Leaf Component (3 Sites)

- `modules/mascot-racer/src/presentation/MascotRacerShell.tsx:229` — removed root `setNowMs(Date.now())`; wired `<RaceClock />` (1 site).
- `modules/mascot-racer/src/presentation/MascotRacerStageView.tsx:58` — removed root `setNowMs(Date.now())`; wired `<RaceClock />` (2 sites).
- `modules/mascot-racer/src/presentation/MascotRacerParticipantView.tsx:162` — removed root `setNowMs(Date.now())`; wired `<RaceClock />` (3 sites).
- Isolated in `modules/mascot-racer/src/presentation/RaceClock.tsx:35` (1 leaf `setInterval`, **0** root re-renders per 500ms tick).

## Verified Exception (1 Site)

- `modules/live-interactions/src/presentation/EngagementAccess.tsx:111` (60000ms session check) — verified safe: monotonic `generation` counter incremented on every `check()`, `onFailure`, and unmount; `document.hidden` check; cleans up interval, all 5 event listeners, and clears CSRF token on unmount.

## Intentionally Preserved Non-HTTP / Local Sites (10 Sites)

- `modules/live-interactions/src/presentation/QuizControlRoom.tsx:139` — local countdown timer
- `modules/live-interactions/src/presentation/QuizParticipantView.tsx:109` — local countdown timer
- `modules/live-interactions/src/presentation/QuizStageView.tsx:128` — local countdown timer
- `modules/live-interactions/src/presentation/stage-audio-engine.ts:54` — TypeScript field type annotation (`ReturnType<typeof setInterval> | null`)
- `modules/live-interactions/src/presentation/stage-audio-engine.ts:287` — Web Audio BGM beat scheduler
- `modules/live-presentations/src/presentation/RemoteControlView.tsx:294` — local clock tick (`1000ms`)
- `modules/live-presentations/src/presentation/RemoteControlView.tsx:336` — local elapsed/timer tick
- `modules/live-presentations/src/presentation/StageView.tsx:341` — local clock tick (`1000ms`)
- `modules/live-raffle/src/presentation/HostPanel.tsx:128` — local raffle spin timer
- `modules/mascot-racer/src/presentation/PixelMascotSprite.tsx:70` — sprite frame animation

**Reconciliation:** `14 + 3 + 1 + 10 = 28/28` occurrences accounted for.
