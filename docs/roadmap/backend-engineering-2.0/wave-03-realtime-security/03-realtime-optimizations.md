# 03 — Realtime Engine Optimizations

1. **Built-in `connectionStateRecovery`**:
   - Enabled `connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false }` on the Socket.IO server.
   - Preserves zero-dependency single-node operation while automatically replaying missed packets after brief mobile/LAN drops.
2. **Word Cloud Initial & Reconnect State Sync**:
   - `attachWordCloudRealtime` now emits `wordcloud:session:updated` immediately on `connection` for `host`, `screen`, and `participant` roles, matching Live Raffle and Live Quiz behavior.
3. **Preserved Wave 1 Hot-Path Optimizations**:
   - Retained the 5-second verified-session cache for 30 Hz `presentation:pointer` events with immediate revocation on `onPermissionsChanged` and session expiry timers.
   - No unnecessary compression or custom binary serialization added (16 KiB frame cap keeps payloads small and CPU overhead minimal).
