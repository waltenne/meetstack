# 05 — Prometheus Metrics Catalog

Exposed at `GET /metrics` (authenticated):

- **HTTP**: `meetstack_http_requests_total`, `meetstack_http_requests_in_flight`, `meetstack_http_errors_total`, `meetstack_http_responses_by_class_total{status_class}`, `meetstack_http_request_duration_p95_ms`.
- **Runtime**: `meetstack_event_loop_lag_p95_ms`, `meetstack_process_uptime_seconds`, `meetstack_process_cpu_user_seconds_total`, `meetstack_process_cpu_system_seconds_total`, `meetstack_process_resident_memory_bytes`, `meetstack_process_heap_used_bytes`, `meetstack_process_heap_total_bytes`.
- **PostgreSQL Pool**: `meetstack_db_pool_total_connections`, `idle`, `waiting`, `errors`.
- **Redis / Cache**: hits, misses, errors, evictions, dirty backlog, latency.
- **Realtime (Socket.IO)**: active connections, total connections/disconnections, active rooms.
- **Background Jobs**: queued, processing, completed, failed, cancelled, recovered, recovery failures, poll errors, lease expirations.
