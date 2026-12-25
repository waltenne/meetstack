# 08 — Realtime Observability

Extended `/metrics` (`apps/api/src/server.ts`) via `getRealtimeStats(io)` (`apps/api/src/realtime.ts`) with zero external collectors and zero high-cardinality labels:

- `meetstack_realtime_active_connections` (gauge): Current connected sockets across all namespaces.
- `meetstack_realtime_connections_total` (counter): Total Socket.IO connections accepted.
- `meetstack_realtime_disconnections_total` (counter): Total Socket.IO disconnections.
- `meetstack_realtime_active_rooms` (gauge): Active non-personal rooms across all namespaces.
- `meetstack_cache_dirty_backlog` (gauge): Pending Redis invalidation backlog entries.
