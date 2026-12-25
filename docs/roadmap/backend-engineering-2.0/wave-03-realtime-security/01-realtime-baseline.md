# 01 — Realtime Baseline

## Architecture

- Single Socket.IO `Server` attached to Fastify HTTP server (`apps/api/src/realtime.ts`).
- `maxHttpBufferSize`: `16384` bytes (16 KiB) — protects against oversized frame DoS.
- Namespaces:
  - `/` (Live Raffle / Draws)
  - `/presentations` (Live Presentations, pointer, remote, Q&A)
  - `/quiz` (Live Quiz)
  - `/wordcloud` (Word Cloud)

## Baseline Gaps Identified

1. **Word Cloud missing initial/reconnect state sync**: `attachWordCloudRealtime` joined rooms on `connection` without emitting current state, leaving newly connected or reconnected clients stale until the next mutation.
2. **No Socket.IO `connectionStateRecovery`**: Transient Wi-Fi/mobile drops lost in-flight events unless clients manually refetched.
3. **No realtime Prometheus metrics**: `/metrics` lacked active Socket.IO connection counts, total connections/disconnections, and active room counts.
