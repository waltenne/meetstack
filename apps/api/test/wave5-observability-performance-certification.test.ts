import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx]!;
}

describe("Wave 5 — Observability, Health/Readiness, Performance & Resilience Certification", () => {
  it("exposes /health/live, /health/startup, /health/ready, degraded states, and low-cardinality Prometheus metrics", async () => {
    let dbHealthy = true;
    const app = await buildServer({
      dbHealthCheck: async () => dbHealthy,
    });

    try {
      const live = await app.inject({ method: "GET", url: "/health/live" });
      expect(live.statusCode).toBe(200);
      expect(live.json().status).toBe("ok");

      const ready = await app.inject({ method: "GET", url: "/health/ready" });
      expect(ready.statusCode).toBe(200);
      const readyBody = ready.json();
      expect(readyBody.status).toBe("ok");
      expect(readyBody.backgroundJobs?.status).toBe("running");

      const startup = await app.inject({
        method: "GET",
        url: "/health/startup",
      });
      expect(startup.statusCode).toBe(200);

      // Fault injection: simulate PostgreSQL temporary unavailability -> 503 degraded on ready, 200 on live
      dbHealthy = false;
      const degradedReady = await app.inject({
        method: "GET",
        url: "/health/ready",
      });
      expect(degradedReady.statusCode).toBe(503);
      expect(degradedReady.json().status).toBe("degraded");
      expect(degradedReady.json().database).toBe("unavailable");

      const stillLive = await app.inject({
        method: "GET",
        url: "/health/live",
      });
      expect(stillLive.statusCode).toBe(200);

      // Recovery: PostgreSQL back online
      dbHealthy = true;
      const recoveredReady = await app.inject({
        method: "GET",
        url: "/health/ready",
      });
      expect(recoveredReady.statusCode).toBe(200);

      // Authenticate admin to inspect /metrics (metrics endpoint is protected)
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Wave5 Admin",
          email: "wave5-admin@meetstack.local",
          password: "Wave5StrongPassword!123",
        },
      });
      expect(boot.statusCode).toBe(201);
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          email: "wave5-admin@meetstack.local",
          password: "Wave5StrongPassword!123",
        },
        headers: { authorization: `Bearer ${boot.json().csrfToken}` },
      });
      expect(login.statusCode).toBe(200);
      const cookie = login.headers["set-cookie"];
      const cookieHeader = Array.isArray(cookie)
        ? cookie.map((c) => c.split(";")[0]).join("; ")
        : String(cookie || "").split(";")[0];

      const metricsRes = await app.inject({
        method: "GET",
        url: "/metrics",
        headers: { cookie: cookieHeader },
      });
      expect(metricsRes.statusCode).toBe(200);
      const body = metricsRes.body;
      expect(body).toContain("meetstack_http_requests_in_flight");
      expect(body).toContain(
        'meetstack_http_responses_by_class_total{status_class="2xx"}',
      );
      expect(body).toContain("meetstack_http_request_duration_p95_ms");
      expect(body).toContain("meetstack_process_uptime_seconds");
      expect(body).toContain("meetstack_process_cpu_user_seconds_total");
      expect(body).toContain("meetstack_jobs_recovered_total");
      expect(body).toContain("meetstack_jobs_poll_errors_total");
      expect(body).toContain("meetstack_jobs_heartbeat_failures_total");
    } finally {
      await app.close();
    }
  });

  it("sustains 250 concurrent API requests within latency budget without 5xx errors", async () => {
    const app = await buildServer();
    try {
      const concurrency = 250;
      const durations: number[] = [];
      const startTotal = performance.now();
      const results = await Promise.all(
        Array.from({ length: concurrency }, async () => {
          const t0 = performance.now();
          const res = await app.inject({ method: "GET", url: "/api/tools" });
          durations.push(performance.now() - t0);
          return res.statusCode;
        }),
      );
      const totalMs = performance.now() - startTotal;
      durations.sort((a, b) => a - b);
      const p50 = percentile(durations, 0.5);
      const p95 = percentile(durations, 0.95);
      const p99 = percentile(durations, 0.99);
      const errors = results.filter((code) => code >= 500).length;

      expect(errors).toBe(0);
      expect(results.every((code) => code === 200)).toBe(true);
      expect(p95).toBeLessThan(250);
      console.log(
        `[Wave5 Benchmark] 250 concurrent GET /api/tools -> total=${totalMs.toFixed(1)}ms p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms p99=${p99.toFixed(1)}ms errors=${errors}`,
      );
    } finally {
      await app.close();
    }
  });

  it("tracks meetstack_http_requests_in_flight idempotently across 2xx, 4xx, and concurrent requests", async () => {
    const app = await buildServer();
    try {
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Gauge Admin",
          email: "gauge-admin@meetstack.local",
          password: "Wave5StrongPassword!123",
        },
      });
      expect(boot.statusCode).toBe(201);
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          email: "gauge-admin@meetstack.local",
          password: "Wave5StrongPassword!123",
        },
        headers: { authorization: `Bearer ${boot.json().csrfToken}` },
      });
      expect(login.statusCode).toBe(200);
      const cookie = login.headers["set-cookie"];
      const cookieHeader = Array.isArray(cookie)
        ? cookie.map((c) => c.split(";")[0]).join("; ")
        : String(cookie || "").split(";")[0];

      // Fire concurrent 2xx and 4xx requests before scraping /metrics
      await Promise.all([
        app.inject({ method: "GET", url: "/api/tools" }),
        app.inject({ method: "GET", url: "/health/live" }),
        app.inject({ method: "GET", url: "/api/non-existent-route-wave5" }),
      ]);

      const metricsRes = await app.inject({
        method: "GET",
        url: "/metrics",
        headers: { cookie: cookieHeader },
      });
      expect(metricsRes.statusCode).toBe(200);
      // Only the active /metrics scrape itself should be in flight
      expect(metricsRes.body).toMatch(
        /^meetstack_http_requests_in_flight 1$/m,
      );
    } finally {
      await app.close();
    }
  });
});
