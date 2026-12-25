# 11 — Resilience & Controlled Fault Injection

- **PostgreSQL Outage Simulation**: Verified `/health/ready` transitions to `503 degraded` (`database: "unavailable"`), `/health/live` stays `200 OK`, and `/health/ready` recovers to `200 OK` when PostgreSQL returns.
- **BackgroundJobEngine Transient Failure Resilience**: Verified `tick()`, `recoverStaleJobs()`, and `renewLease()` increment observable error counters and log structured warnings without crashing the Node.js process.
