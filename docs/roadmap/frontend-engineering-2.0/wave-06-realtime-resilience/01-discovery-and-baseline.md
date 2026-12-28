# 01 — Wave 6 Discovery & Baseline (Realtime Experience & Resilience)

- **Branch:** `refactor/frontend-realtime-resilience`
- **Baseline (Wave 5 frozen):** code `7dfdc68` / docs `20a0bc3`

## 1. Socket.IO Connection, Namespace & Listener Inventory (Before)

| Module / File                                                   | Namespace                                | Auth / Role Isolation                                                                                 | Reconnection Options                                                                                           | HTTP Fallback                                               | Version / Dedup Guard          | Risks Identified                                                                 |
| :-------------------------------------------------------------- | :--------------------------------------- | :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------- | :----------------------------- | :------------------------------------------------------------------------------- |
| `modules/live-presentations/src/presentation/client.ts`         | `/presentations`                         | `code`, `role` (`host`/`stage`/`audience`), `hostToken` (host only)                                   | `reconnection: true`, `reconnectionAttempts: 20`, `reconnectionDelay: 1000`                                    | Manual caller fetch                                         | None shared                    | No `reconnectionDelayMax` or jitter; inconsistent backoff; no shared event dedup |
| `modules/live-raffle/src/presentation/client.ts`                | `/` (root)                               | `code`, `role` (`host`/`participant`/`screen`), `hostToken` (host only)                               | Socket.IO defaults (no explicit backoff/jitter)                                                                | Caller fetch                                                | None shared                    | Unbounded default backoff; no explicit `onConnect`/`onDisconnect` resync hook    |
| `modules/live-interactions/src/presentation/useQuizRealtime.ts` | `/quiz`                                  | `sessionId`, `role` (`host`/`screen`/`participant`), `hostToken` / `participantId`+`participantToken` | `reconnection: true`, `reconnectionAttempts: Infinity`, `reconnectionDelay: 600`, `reconnectionDelayMax: 4000` | `createSerializedPoller` (2.5s–10s) only while disconnected | `createVersionGuard` (Wave 3)  | No jitter (`randomizationFactor`); no shared event/action idempotency helper     |
| `WordCloud` / `MascotRacer`                                     | HTTP polling (Wave 3 `SerializedPoller`) | Session/role scoped                                                                                   | Exponential backoff via `SerializedPoller`                                                                     | Native HTTP                                                 | `VersionGuard` (where applied) | Must remain isolated from Socket.IO changes                                      |

## 2. Connectivity & Local-First Baseline (Before)

- `apps/web/src/lib/connectivity-state.ts` classifies `online_local`, `offline_external_lan_available`, `server_unavailable`, `reconnecting`, `unauthenticated`, `session_expired`, `api_error`.
- `apps/web/src/components/LocalAvailabilityBanner.tsx` renders `role="status" aria-live="polite"`.
- **Gap:** No anti-flap hysteresis/debounce for transient `reconnecting` / `server_unavailable` oscillations, which can trigger excessive `aria-live` announcements.

## 3. Measurable Acceptance Criteria

1. **Unified options & lifecycle:** All 3 Socket.IO clients reuse `buildResilientSocketOptions` from `@meetstack/realtime` (explicit exponential backoff + jitter).
2. **Zero duplicate listeners / leaked sockets:** Managed cleanup removes all registered listeners and disconnects cleanly on unmount/session change.
3. **Zero stale HTTP overwrites & event duplication:** `createVersionGuard` + `createEventDeduplicator` reject duplicate and out-of-order updates.
4. **Idempotency & safety:** `createIdempotentActionGuard` blocks duplicate non-destructive commands/votes, never auto-replays destructive actions, and never falsely confirms rejected operations.
5. **Anti-flap accessibility:** `createConnectivityStabilizer` suppresses transient blips below hysteresis threshold before updating `aria-live` announcements, while preserving `offline_external_lan_available` vs `server_unavailable`.
6. **Preservation:** Wave 4 operational budgets preserved (`Entry JS <= 510,000 B`, `Entry CSS <= 210,000 B`, `Entry CSS Brotli <= 30,000 B`) and Wave 5 WCAG 2.2 AA compliance preserved.
