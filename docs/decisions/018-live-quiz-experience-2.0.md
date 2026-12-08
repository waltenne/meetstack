# ADR-018: Live Quiz Experience 2.0 — Lifecycle, Authoritative State Machine, Theme Tokens & Local-First Stage Audio

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `@meetstack/contracts`, `@meetstack/module-live-interactions`, `@meetstack/api`

## Context

The initial Live Quiz v2 implementation suffered from:

1. Archived quizzes leaking into operational listings and accepting new session launches.
2. In-memory-only session tracking with no `INTERRUPTED` state, no `lastActivityAt`, and no global session management.
3. Premature participant score/correctness leakage before `ANSWER_REVEALED`, and missing live `optionCounts` in Host Console.
4. 1.2s HTTP polling on Stage/Participant/Host views instead of Socket.IO `/quiz`, causing timer lag at `0s` and stale waiting screens.
5. Plain administrative Stage UI with no presentation themes, motion levels, or stage audio.

## Decision

1. **Separated Quiz & Session Lifecycles:**
   - Quizzes (`draft | published | archived`) are segregated from operational listings by default (`includeArchived !== true`). Starting sessions on archived quizzes is blocked at service and HTTP layers (`409`).
   - Sessions persist to disk (`MEETSTACK_QUIZ_SESSIONS_STORE`) with `lastActivityAt` and transition active sessions to `INTERRUPTED` across server restarts, supporting authenticated recovery (`POST /api/quiz-sessions/:sessionId/recover`) and closure (`POST /api/quiz-sessions/:sessionId/force-close`).
2. **Authoritative Runtime State Machine & Socket.IO `/quiz`:**
   - Added `COUNTDOWN` (authoritative server preparation timer) and `INTERRUPTED` states.
   - `buildPublicState()` masks current-question score, rank, and counts until `ANSWER_REVEALED`; `buildHostState()` always exposes live `optionCounts` and `itemsSummary`.
   - `GET /api/public/quiz-sessions/:sessionId/state` enforces `participantToken` whenever `participantId` is supplied (`401` otherwise).
   - `/results`, `/analytics`, `/leaderboard`, and `/export` enforce `hostToken` whenever `session.status !== "FINISHED"`.
   - Unified `useQuizRealtime` hook connects Stage, Participant, and Host Console to Socket.IO `/quiz` with monotonic `stateVersion` guarding and disconnect-only HTTP fallback.
3. **Token-Based Theme & Motion System:**
   - 4 presentation themes (`classic`, `arcade`, `gameshow`, `cozy`) powered by CSS custom properties and shared components (zero component duplication).
   - 8 distinct answer colors + geometric shapes (`▲ ◆ ● ■ ★ ⬢ ✚ ⬟`) synchronized across Stage and Participant.
   - 3 motion levels (`reduced`, `standard`, `enhanced`) using GPU-only `opacity`/`transform` and respecting `prefers-reduced-motion`.
4. **Local-First Stage Audio Engine (`StageAudioEngine`):**
   - Procedural Web Audio API synthesizer exclusively instantiated in `QuizStageView` (never in Host Console or Participant).
   - 3 independent channels (`master`, `bgm`, `sfx`), ducking, mute, explicit autoplay unlock, and multi-stage `audioLeader` control. Zero external CDN/API dependencies.

## Consequences

- Full offline / Local-First compatibility with zero mandatory external services.
- Strict separation of public vs. host payloads prevents client-side cheating or premature answer/score disclosure.
- Rollback is isolated to `@meetstack/contracts`, `modules/live-interactions`, and `apps/api/src/{quiz-routes,realtime,server}.ts` with backward-compatible Zod defaults.
