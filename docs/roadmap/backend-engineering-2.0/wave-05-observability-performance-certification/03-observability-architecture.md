# 03 — Unified Observability Architecture

- **Local-First, Zero Mandatory External Collectors**: Structured JSON logging via Fastify/Pino with redaction (`LOGGER_REDACT_PATHS`) + lightweight Prometheus text exposition at `/metrics` (admin-authenticated, never exposed publicly).
- **Low-Cardinality Guarantee**: All Prometheus labels are bounded enums (e.g. `status_class="2xx|3xx|4xx|5xx"`); high-cardinality IDs (`requestId`, `jobId`) live strictly in structured logs.
