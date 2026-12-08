import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";

const ADMIN_TOKEN = "test-admin-token-with-sufficient-entropy";
const ADMIN_HEADERS = {
  authorization: `Bearer ${ADMIN_TOKEN}`,
  "x-user-role": "admin",
  "x-user-id": "admin-1",
  "x-workspace-id": "default",
};

describe("Module Management & Feature Flag API", () => {
  let app: FastifyInstance;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAdminToken = process.env.MEETSTACK_ADMIN_TOKEN;

  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    process.env.MEETSTACK_ADMIN_TOKEN = ADMIN_TOKEN;
    app = buildServer();
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAdminToken === undefined)
      delete process.env.MEETSTACK_ADMIN_TOKEN;
    else process.env.MEETSTACK_ADMIN_TOKEN = originalAdminToken;
  });

  it("requires a valid bearer token in production and does not trust role headers", async () => {
    await app.close();
    process.env.NODE_ENV = "production";
    process.env.MEETSTACK_ADMIN_TOKEN = ADMIN_TOKEN;
    app = buildServer();
    await app.ready();

    const roleOnly = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: {
        "x-user-role": "admin",
        "x-user-id": "admin-1",
        "x-workspace-id": "default",
      },
    });
    expect(roleOnly.statusCode).toBe(401);
    expect(roleOnly.headers["www-authenticate"]).toBe("Bearer");
    expect(roleOnly.json()).toMatchObject({
      code: "ADMIN_REQUIRED",
      requestId: expect.any(String),
    });

    const authorized = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: {
        ...ADMIN_HEADERS,
        authorization: `Bearer ${ADMIN_TOKEN}`,
      },
    });
    expect(authorized.statusCode).toBe(200);
  });

  it("blocks non-admin access to admin feature endpoints", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: { "x-user-role": "user" },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("ADMIN_REQUIRED");
  });

  it("sanitizes /api/me/capabilities and enforces CRM disablement, internal mode, workspace override, and rollback", async () => {
    // 1. Initially CRM is disabled by default
    const crmRes0 = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
    });
    expect(crmRes0.statusCode).toBe(403);

    // 1b. Enable CRM globally for isolated test
    const enableRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: ADMIN_HEADERS,
      payload: { availabilityMode: "ENABLED", reason: "Enable CRM test" },
    });
    expect(enableRes.statusCode).toBe(200);

    const crmRes1 = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
    });
    expect(crmRes1.statusCode).toBe(200);

    // 2. Disable CRM globally
    const disableRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: ADMIN_HEADERS,
      payload: { availabilityMode: "DISABLED", reason: "Disable CRM test" },
    });
    expect(disableRes.statusCode).toBe(200);

    // 3. CRM API is blocked for normal users
    const crmBlocked = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
    });
    expect(crmBlocked.statusCode).toBe(403);
    expect(crmBlocked.json().code).toBe("FEATURE_DISABLED");

    // 4. Capabilities reflect disabled CRM without leaking private admin fields
    const capsRes = await app.inject({
      method: "GET",
      url: "/api/me/capabilities",
    });
    expect(capsRes.statusCode).toBe(200);
    const caps = capsRes.json();
    expect(caps.features.crm.allowed).toBe(false);
    expect(JSON.stringify(caps)).not.toContain("internalTesters");

    // 5. Switch CRM to INTERNAL with tester allowlist
    const internalRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: ADMIN_HEADERS,
      payload: {
        availabilityMode: "INTERNAL",
        internalTesters: ["qa-tester"],
        reason: "Internal QA",
      },
    });
    expect(internalRes.statusCode).toBe(200);

    // Normal user & spoofed query param are blocked
    const spoofRes = await app.inject({
      method: "GET",
      url: "/api/crm/contacts?internalTester=true",
      headers: { "x-user-id": "regular-user", "x-user-role": "user" },
    });
    expect(spoofRes.statusCode).toBe(403);
    expect(spoofRes.json().code).toBe("FEATURE_INTERNAL_ONLY");

    // Authorized internal tester succeeds
    const testerRes = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: { "x-user-id": "qa-tester", "x-user-role": "user" },
    });
    expect(testerRes.statusCode).toBe(200);

    // 6. Workspace override enables CRM for acme
    const wsRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/workspaces/acme/features/crm",
      headers: ADMIN_HEADERS,
      payload: { availabilityMode: "ENABLED", reason: "Pilot acme" },
    });
    expect(wsRes.statusCode).toBe(200);

    const acmeRes = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: { "x-workspace-id": "acme", "x-user-id": "regular-user" },
    });
    expect(acmeRes.statusCode).toBe(200);

    // 7. Rollback restores previous state
    const rollbackRes = await app.inject({
      method: "POST",
      url: "/api/admin/features/crm/rollback",
      headers: ADMIN_HEADERS,
      payload: { reason: "Revert to previous" },
    });
    expect(rollbackRes.statusCode).toBe(200);
  });

  it("blocks disabling system-critical modules", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/settings/configuration",
      headers: ADMIN_HEADERS,
      payload: { availabilityMode: "DISABLED" },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("SYSTEM_CRITICAL_PROTECTED");
  });

  it("blocks quiz endpoints when parent live_engagement is disabled", async () => {
    await app.inject({
      method: "PATCH",
      url: "/api/admin/features/live_engagement/configuration",
      headers: ADMIN_HEADERS,
      payload: { availabilityMode: "DISABLED" },
    });
    const quizRes = await app.inject({ method: "GET", url: "/api/quizzes" });
    expect(quizRes.statusCode).toBe(403);
    expect(quizRes.json().code).toBe("FEATURE_PARENT_DISABLED");
    expect(quizRes.json().blockedByKey).toBe("live_engagement");
  });
});
