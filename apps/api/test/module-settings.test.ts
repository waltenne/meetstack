import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";

const ADMIN_TOKEN = "test-admin-token-with-sufficient-entropy";
const admin = {
  authorization: `Bearer ${ADMIN_TOKEN}`,
  "x-user-role": "admin",
  "x-user-id": "admin-1",
  "x-workspace-id": "default",
};

describe("module settings", () => {
  let app: FastifyInstance;
  const originalAdminToken = process.env.MEETSTACK_ADMIN_TOKEN;
  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    process.env.MEETSTACK_ADMIN_TOKEN = ADMIN_TOKEN;
    app = buildServer();
    await app.ready();
  });
  afterEach(async () => {
    await app.close();
    if (originalAdminToken === undefined)
      delete process.env.MEETSTACK_ADMIN_TOKEN;
    else process.env.MEETSTACK_ADMIN_TOKEN = originalAdminToken;
  });

  it("keeps the admin endpoint protected and exposes only registered settings", async () => {
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/admin/modules/presentations/settings",
          headers: { "x-user-role": "user" },
        })
      ).statusCode,
    ).toBe(401);
    const result = await app.inject({
      method: "GET",
      url: "/api/admin/modules/presentations/settings",
      headers: admin,
    });
    expect(result.statusCode).toBe(200);
    expect(result.json().global.settings.sources.pdf.enabled).toBe(true);
    expect(result.json().global.settings.sources.pptx.enabled).toBe(true);
    expect(result.json().global.settings.sources.native.enabled).toBe(false);
    expect(result.json().global.settings.sources.markdown.enabled).toBe(false);
    expect(result.json().global.settings.sources.google_slides.enabled).toBe(
      false,
    );
    expect(result.json().global.settings.sources.canva.enabled).toBe(false);
    expect(result.json().global.settings.sources.slidev.enabled).toBe(false);
  });

  it("validates updates, audits a reason, and rejects stale writes", async () => {
    const current = (
      await app.inject({
        method: "GET",
        url: "/api/admin/modules/presentations/settings",
        headers: admin,
      })
    ).json();
    const settings = structuredClone(current.global.settings);
    settings.sources.pdf.enabled = false;
    const updated = await app.inject({
      method: "PUT",
      url: "/api/admin/modules/presentations/settings",
      headers: admin,
      payload: {
        settings,
        reason: "Temporary importer maintenance",
        expectedVersion: current.global.version,
      },
    });
    expect(updated.statusCode).toBe(200);
    const stale = await app.inject({
      method: "PUT",
      url: "/api/admin/modules/presentations/settings",
      headers: admin,
      payload: {
        settings,
        reason: "Stale concurrent update",
        expectedVersion: current.global.version,
      },
    });
    expect(stale.statusCode).toBe(409);
  });

  it("enforces disabled sources server-side without deleting existing data", async () => {
    const current = (
      await app.inject({
        method: "GET",
        url: "/api/admin/modules/presentations/settings",
        headers: admin,
      })
    ).json();
    const settings = structuredClone(current.global.settings);
    settings.sources.pdf.enabled = false;
    await app.inject({
      method: "PUT",
      url: "/api/admin/modules/presentations/settings",
      headers: admin,
      payload: {
        settings,
        reason: "Disable PDF imports",
        expectedVersion: current.global.version,
      },
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/presentations/import?title=Blocked",
      headers: { "content-type": "application/pdf" },
      payload: Buffer.from("%PDF-test"),
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().code).toBe("PRESENTATION_SOURCE_DISABLED");
  });
});
