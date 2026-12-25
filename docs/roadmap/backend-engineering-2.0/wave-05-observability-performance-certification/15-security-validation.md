# 15 — Security Validation

- `/health/startup` explicitly classified alongside `/health/live` and `/health/ready` in `apps/api/src/authorization-middleware.ts`.
- `/metrics` remains strictly authenticated (fail-closed) and never leaks secrets or high-cardinality PII.
- Structured job error logs truncate messages to 200 chars and inherit Fastify redaction rules.
