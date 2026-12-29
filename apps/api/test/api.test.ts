import apiPackage from "../package.json" with { type: "json" };
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import { ModuleRegistry, SessionService } from "@meetstack/core";

describe("MeetStack API - Endpoints & Healthcheck", () => {
  let app: FastifyInstance;
  let adminAuth: Record<string, string>;

  beforeAll(async () => {
    const registry = new ModuleRegistry();
    const sessionService = new SessionService();
    app = buildServer({ registry, sessionService });
    await app.ready();

    // IAM bootstrap + login to obtain session cookie + CSRF token.
    const bootstrapResponse = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: {
        name: "Admin Test",
        email: "admin@test.local",
        password: "admin-password-123",
      },
    });
    expect([201, 409]).toContain(bootstrapResponse.statusCode);
    const loginResponse = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@test.local", password: "admin-password-123" },
      headers: {
        authorization: `Bearer ${bootstrapResponse.json().csrfToken}`,
      },
    });
    expect(loginResponse.statusCode).toBe(200);
    const login = loginResponse.json();
    const cookie = loginResponse.headers["set-cookie"];
    adminAuth = {
      cookie: (Array.isArray(cookie) ? cookie[0] : cookie) ?? "",
      "x-csrf-token": login.csrfToken,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health should return 200 with service metadata and uptime", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("meetstack-api");
    expect(body.version).toBe(apiPackage.version);
    expect(body.database).toBe("in-memory");
    expect(body.uptime).toBeTypeOf("number");
    expect(body.timestamp).toBeDefined();
  });

  it("GET /health should report dynamic database health status", async () => {
    const healthyApp = buildServer({ dbHealthCheck: async () => true });
    const healthyRes = await healthyApp.inject({
      method: "GET",
      url: "/health",
    });
    expect(JSON.parse(healthyRes.payload).database).toBe("healthy");
    expect(JSON.parse(healthyRes.payload).status).toBe("ok");
    await healthyApp.close();

    const unhealthyApp = buildServer({ dbHealthCheck: async () => false });
    const unhealthyRes = await unhealthyApp.inject({
      method: "GET",
      url: "/health",
    });
    expect(JSON.parse(unhealthyRes.payload).database).toBe("unavailable");
    expect(JSON.parse(unhealthyRes.payload).status).toBe("degraded");
    await unhealthyApp.close();
  });

  it("GET /api/tools should return all registered tools in the catalog", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/tools",
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload);
    expect(body.total).toBe(5);
    expect(body.tools).toHaveLength(5);

    const ids = body.tools.map((t: { id: string }) => t.id);
    expect(ids).toContain("live-presentations");
    expect(ids).toContain("live-raffle");
    expect(ids).toContain("live-interactions");
    expect(ids).toContain("crm");
  });

  it("GET /api/tools/:id should return specific tool manifest", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/tools/live-raffle",
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload);
    expect(body.id).toBe("live-raffle");
    expect(body.name).toBe("Live Raffle");
    expect(body.capabilities).toContain("cryptographic_randomness");
  });

  it("GET /api/tools/:id should return 404 for unknown tool", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/tools/unknown-tool-xyz",
    });

    expect(response.statusCode).toBe(404);
    const body = JSON.parse(response.payload);
    expect(body.code).toBe("MODULE_NOT_FOUND");
  });

  it("POST /api/sessions should create session for registered tool", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/sessions",
      headers: adminAuth,
      payload: {
        toolId: "live-raffle",
        title: "Sorteio Meetup",
      },
    });

    expect(response.statusCode).toBe(201);
    const body = JSON.parse(response.payload);
    expect(body.id).toBeDefined();
    expect(body.publicCode).toHaveLength(6);
    expect(body.toolId).toBe("live-raffle");
    expect(body.status).toBe("pending");

    // Query session by publicCode
    const lookupResponse = await app.inject({
      method: "GET",
      url: `/api/sessions/${body.publicCode}`,
    });

    expect(lookupResponse.statusCode).toBe(200);
    const lookupBody = JSON.parse(lookupResponse.payload);
    expect(lookupBody.id).toBe(body.id);
    expect(lookupBody.publicCode).toBe(body.publicCode);
  });

  it("POST /api/sessions should reject creation for unregistered tool", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/sessions",
      headers: adminAuth,
      payload: {
        toolId: "unregistered-tool",
      },
    });

    expect(response.statusCode).toBe(400);
    const body = JSON.parse(response.payload);
    expect(body.code).toBe("UNREGISTERED_TOOL");
  });
});
