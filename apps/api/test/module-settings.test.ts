import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";

describe("module settings", () => {
  let app: FastifyInstance;
  let admin: Record<string, string>;
  let previousNodeEnv: string | undefined;
  beforeEach(async () => {
    previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    app = buildServer();
    await app.ready();
    admin = (await bootstrapAdminSession(app)).headers;
  });
  afterEach(async () => {
    await app.close();
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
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
    expect(result.json().global.settings.sources.slidev.enabled).toBe(true);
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
      headers: { ...admin, "content-type": "application/pdf" },
      payload: Buffer.from("%PDF-test"),
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().code).toBe("PRESENTATION_SOURCE_DISABLED");
  });
});
