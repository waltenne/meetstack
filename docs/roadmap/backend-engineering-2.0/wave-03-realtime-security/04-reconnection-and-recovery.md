# 04 — Reconnection & State Recovery

## Recovery Mechanisms

- **Socket.IO `connectionStateRecovery`**: Buffers missed packets up to 2 minutes (`maxDisconnectionDuration: 120000`) with `skipMiddlewares: false` so every reconnecting socket is re-authenticated and re-authorized before resuming.
- **Full Snapshot Fallback on Connect**:
  - Live Raffle: emits `RaffleEvents.snapshot` + history on connect.
  - Live Quiz: emits `quiz:session:updated` (role-scoped) on connect.
  - Word Cloud: emits `wordcloud:session:updated` (role-scoped) on connect (**fixed in Wave 3**).
- **Revocation Safety**: `authorizationService.onPermissionsChanged` emits `auth:revoked` and forcefully disconnects (`socket.disconnect(true)`) all sockets belonging to the affected user across all namespaces.
