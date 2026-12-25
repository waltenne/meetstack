# 08 — Performance Budgets

| Metric                                            | Budget    | Measured (Wave 5) | Status   |
| :------------------------------------------------ | :-------- | :---------------- | :------- |
| API p95 latency (250 concurrent `GET /api/tools`) | `< 250ms` | `36.0ms`          | **PASS** |
| API 5xx error rate under 250 concurrent requests  | `0%`      | `0%` (0/250)      | **PASS** |
| Liveness probe (`/health/live`) during DB outage  | `200 OK`  | `200 OK`          | **PASS** |
