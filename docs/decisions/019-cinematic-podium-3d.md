# ADR-019: Cinematic Podium 3D & Championship Celebration Architecture

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `@meetstack/contracts`, `@meetstack/module-live-interactions`, `@meetstack/api`
- **Supersedes / Extends:** [ADR-018: Live Quiz Experience 2.0](./018-live-quiz-experience-2.0.md)

## Context

Live Quiz Experience 2.0 delivered an authoritative runtime state machine, Socket.IO `/quiz` synchronization, theme tokens, and a procedural Stage audio engine, while rendering the final podium as a static 2D list with `canvas-confetti`. For live events on large stage displays, the closing ceremony needed:

1. A dramatic, TV-grade 3D podium reveal (`Bronze -> Silver -> Champion Suspense -> Champion -> Finale`) synchronized across Stage, Host Console, and Participant mobile devices.
2. Zero premature winner leakage in public payloads, participant views, or analytics endpoints during suspense phases.
3. Zero regressions in bundle size for Participant mobile clients or non-podium routes, and reliable fallback on headless browsers, software WebGL, or low-end GPUs.
4. 100% Local-First operation with zero external CDNs, proprietary 3D models, or commercial audio assets.

## Decision

1. **Direct Three.js Engine (`PodiumSceneController`) Lazy-Loaded via `React.lazy`:**
   - Implemented an imperative Three.js (`^0.187.0`) controller ([podium-scene.ts](../../modules/live-interactions/src/presentation/podium/podium-scene.ts)) mounted inside [CinematicPodiumCanvas.tsx](../../modules/live-interactions/src/presentation/podium/CinematicPodiumCanvas.tsx) and loaded dynamically via `React.lazy` inside [CinematicPodium.tsx](../../modules/live-interactions/src/presentation/podium/CinematicPodium.tsx).
   - Direct Three.js was chosen over React Three Fiber for this isolated scene to avoid React reconciler overhead on per-frame animations, throttling React DOM anchor updates (`WinnerOverlay`) to ~15Hz (every 3 frames) and throttling GPU rendering during `celebration_idle` (`20`/`24`/`30` FPS by quality tier).
   - **Bundle Impact:** `CinematicPodiumCanvas` splits into an isolated lazy chunk (`apps/web/dist/assets/CinematicPodiumCanvas-B9TOty-z.js`, `18.5K` / `~19 KB`), and [QuizParticipantView.tsx](../../modules/live-interactions/src/presentation/QuizParticipantView.tsx) imports zero Three.js code.

2. **Authoritative Server Timeline & Immutable `finalLeaderboardSnapshot`:**
   - [podium-timeline.ts](../../modules/live-interactions/src/domain/podium-timeline.ts) defines deterministic phase scheduling (`10s`, `20s`, `30s`) and manual stepping across `idle -> intro -> bronze -> silver -> champion_suspense -> champion -> finale -> celebration_idle`.
   - On `finishSession()` or `forceCloseSession(..., "finish")`, [quiz-session-service.ts](../../modules/live-interactions/src/application/quiz-session-service.ts) freezes `session.finalLeaderboardSnapshot = structuredClone(frozen)` so post-finish moderation, replay, or skip never alter historical winners.

3. **Strict Anti-Leakage During Suspense:**
   - While `podiumSuspenseActive` is true (ceremony not completed and phase before `finale`/`celebration_idle`), `buildPublicState()` filters `podium` strictly to `revealedRanks`, returns `leaderboard: []`, and masks `myParticipant.rank` as `null` for unrevealed top-3 participants.
   - `getAnalytics()` (backing `/results`, `/analytics`, `/leaderboard`, and `/export`) rejects unauthenticated requests (`403`) whenever `championStillHidden` is true (`!ceremonyCompleted && !revealedRanks.includes(1)`).
   - `QuizHostStateV2.privatePodium` provides host-authenticated visibility (`hostToken`) into upcoming winners in [QuizControlRoom.tsx](../../modules/live-interactions/src/presentation/QuizControlRoom.tsx).

4. **Stage-Only Audio Choreography:**
   - [stage-audio-engine.ts](../../modules/live-interactions/src/presentation/stage-audio-engine.ts) adds procedural Web Audio podium events (`podium_intro`, `podium_suspense`, `bronze_reveal`, `silver_reveal`, `champion_suspense`, `champion_reveal`, `trophy_reveal`, `celebration`, `podium_idle`, `podium_exit`) invoked exclusively in [QuizStageView.tsx](../../modules/live-interactions/src/presentation/QuizStageView.tsx), deduplicated by `podium:${phase}:${stateVersion}`. Host Console and Participant views remain completely silent.

5. **Automatic 2D Fallback & 100% Procedural Local-First Assets:**
   - [CinematicPodium.tsx](../../modules/live-interactions/src/presentation/podium/CinematicPodium.tsx) seamlessly falls back to [PodiumFallback2D.tsx](../../modules/live-interactions/src/presentation/podium/PodiumFallback2D.tsx) on `forceFallback2D`, `settings.enabled === false`, `!detectWebGLSupport()`, `PodiumErrorBoundary` errors, or `webglcontextlost`.
   - All 3D geometries (platforms, sculpted trophy via `LatheGeometry`, octagonal crystal emblem, `InstancedMesh` particles/confetti, `CanvasTexture` rank plaques) and icons (`lucide-react`, ISC) are procedural/local under MIT/ISC licenses with zero external network calls.

## Consequences

- **Positive:** Broadcast-quality 3D stage ceremony with four visual presets (`neon`, `awards`, `arcade`, `classic`), responsive participant 2D sync, full offline/Local-First compatibility, and zero Three.js cost on mobile participant devices.
- **Trade-offs:** Server timers advance automatic ceremonies in-process while active, with wall-clock elapsed calculation (`startedAt`, `accumulatedPauseMs`, `pausedAt`) keeping timelines accurate across pause/resume and state syncs.
- **Rollback Plan:** Disabling `settings.podium.enabled = false` in quiz configuration (or `QuizPodiumSettingsSchema` default) immediately bypasses the 3D ceremony and renders `PodiumFallback2D` with all ranks revealed; `forceFallback2D` can also disable WebGL per view without touching backend contracts (`QuizPodiumSettingsSchema` and `QuizPodiumStateSchema` preserve backward-compatible defaults).
