# 10 — Observability

## New Prometheus Metrics (`/metrics`)

All new metrics are strictly low-cardinality (zero user IDs, workspace IDs, filenames, or job IDs as labels) and protected behind the authenticated `/metrics` endpoint:

### Background Jobs

- `meetstack_jobs_queued_total` (counter)
- `meetstack_jobs_processing` (gauge)
- `meetstack_jobs_completed_total` (counter)
- `meetstack_jobs_failed_total` (counter)
- `meetstack_jobs_cancelled_total` (counter)
- `meetstack_jobs_retries_total` (counter)
- `meetstack_jobs_avg_wait_ms` (gauge)
- `meetstack_jobs_avg_processing_ms` (gauge)

### Object Storage

- `meetstack_storage_bytes_uploaded_total` (counter)
- `meetstack_storage_bytes_downloaded_total` (counter)
- `meetstack_storage_failures_total` (counter)
- `meetstack_storage_aborted_transfers_total` (counter)

### Document Converter

- `meetstack_converter_active_processes` (gauge)
- `meetstack_converter_avg_duration_ms` (gauge)
