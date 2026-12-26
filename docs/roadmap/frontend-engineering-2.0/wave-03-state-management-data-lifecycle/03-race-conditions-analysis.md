# 03 — Race Conditions Analysis

## High-Risk Patterns Identified

1. **Unserialized Polling Without `AbortController`:**
   - With 28 `setInterval` sites and only 3 `AbortController` usages across the frontend, slow HTTP responses can resolve **after** newer responses and overwrite fresher UI state (last-response-wins bug).
   - Primary offenders: `MascotRacerStageView.tsx:53`, `MascotRacerParticipantView.tsx:157`, `WordCloudControlRoom.tsx:74`, `WordCloudStageView.tsx:41`, `WordCloudParticipantView.tsx:48`, `QuizSessionLobby.tsx:75`, `InteractionAudienceView.tsx:26`, `InteractionStageView.tsx:21`, `InteractionRemoteView.tsx:28`.
2. **Unmount / Route-Switch State Updates:**
   - Clearing `setInterval` on unmount does not cancel in-flight `fetch()` promises.
3. **Auth / Bootstrap Parallel Cascade:**
   - On unauthenticated load of `/`, `CapabilitiesContext`, `UserPreferencesContext`, and `WorkspaceSettingsContext` fire parallel requests (`/api/auth/me`, `/api/auth/me/permissions`, `/api/settings/preferences`, `/api/settings/workspace`) resulting in duplicate `/api/auth/me` calls and 401 responses before login completes.
4. **Realtime vs Polling Overlap:**
   - `useQuizRealtime.ts:103` runs a fallback interval alongside Socket.IO listeners without a shared monotonic version/sequence guard.
