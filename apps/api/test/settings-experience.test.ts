import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SettingsService } from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

const ADMIN_TOKEN = "test-admin-token-with-sufficient-entropy";
const ADMIN_AUTHORIZATION = { authorization: `Bearer ${ADMIN_TOKEN}` };

describe("Settings Experience 2.0 API", () => {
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

  it("uses bearer authentication for administrative settings in production", async () => {
    await app.close();
    process.env.NODE_ENV = "production";
    process.env.MEETSTACK_ADMIN_TOKEN = ADMIN_TOKEN;
    app = buildServer();
    await app.ready();

    const roleOnly = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { "x-user-role": "admin" },
      payload: { name: "Rejected spoof" },
    });
    expect(roleOnly.statusCode).toBe(401);
    expect(roleOnly.headers["www-authenticate"]).toBe("Bearer");

    const authenticated = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: {
        "x-user-role": "admin",
        ...ADMIN_AUTHORIZATION,
      },
      payload: { name: "Authenticated admin" },
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it("filters settings registry by caller role and never exposes sensitive items", async () => {
    const userRes = await app.inject({
      method: "GET",
      url: "/api/settings/registry",
      headers: { "x-user-role": "user" },
    });
    expect(userRes.statusCode).toBe(200);
    const userItems = userRes.json().items as Array<{
      key: string;
      requiredPermissions: string[];
    }>;
    expect(userItems.some((i) => i.key === "user.theme")).toBe(true);
    expect(userItems.some((i) => i.key === "system.modules")).toBe(false);

    const adminRes = await app.inject({
      method: "GET",
      url: "/api/settings/registry",
      headers: { "x-user-role": "admin" },
    });
    expect(adminRes.statusCode).toBe(200);
    const adminItems = adminRes.json().items as Array<{ key: string }>;
    expect(adminItems.some((i) => i.key === "system.modules")).toBe(true);
  });

  it("persists and resets user preferences per userId", async () => {
    const patchRes = await app.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: { "x-user-id": "user-1" },
      payload: {
        theme: "system",
        density: "compact",
        motion: "reduced",
        language: "en",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().theme).toBe("system");
    expect(patchRes.json().density).toBe("compact");

    // Different user still has defaults
    const otherRes = await app.inject({
      method: "GET",
      url: "/api/settings/preferences",
      headers: { "x-user-id": "user-2" },
    });
    expect(otherRes.json().theme).toBe("dark");

    const resetRes = await app.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
      headers: { "x-user-id": "user-1" },
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json().theme).toBe("dark");
    expect(resetRes.json().density).toBe("comfortable");
  });

  it("enforces admin RBAC on workspace updates and audit endpoint", async () => {
    const nonAdminWs = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { "x-user-role": "user" },
      payload: { name: "Hacked" },
    });
    expect(nonAdminWs.statusCode).toBe(401);

    const adminWs = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: {
        ...ADMIN_AUTHORIZATION,
        "x-user-role": "admin",
        "x-workspace-id": "default",
      },
      payload: { name: "MeetStack Live" },
    });
    expect(adminWs.statusCode).toBe(200);
    expect(adminWs.json().name).toBe("MeetStack Live");

    const nonAdminAudit = await app.inject({
      method: "GET",
      url: "/api/settings/audit",
      headers: { "x-user-role": "user" },
    });
    expect(nonAdminAudit.statusCode).toBe(401);

    const adminAudit = await app.inject({
      method: "GET",
      url: "/api/settings/audit",
      headers: { ...ADMIN_AUTHORIZATION, "x-user-role": "admin" },
    });
    expect(adminAudit.statusCode).toBe(200);
    expect(adminAudit.json().events.length).toBeGreaterThan(0);
  });

  it("persists accent colors per workspace and rejects colors outside the palette", async () => {
    const first = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: {
        ...ADMIN_AUTHORIZATION,
        "x-user-role": "admin",
        "x-workspace-id": "workspace-a",
      },
      payload: { accentColor: "#2563eb" },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().accentColor).toBe("#2563eb");

    const isolated = await app.inject({
      method: "GET",
      url: "/api/settings/workspace",
      headers: { "x-workspace-id": "workspace-b" },
    });
    expect(isolated.statusCode).toBe(200);
    expect(isolated.json().accentColor).toBe("#356c58");

    const invalid = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: {
        ...ADMIN_AUTHORIZATION,
        "x-user-role": "admin",
        "x-workspace-id": "workspace-a",
      },
      payload: { accentColor: "#ffffff" },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("survives service restart and does not confirm failed persistence", async () => {
    const temporaryRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "meetstack-settings-"),
    );
    const statePath = path.join(temporaryRoot, "settings.json");
    try {
      const persistentService = new SettingsService({
        persistencePath: statePath,
      });
      persistentService.updateUserPreferences("restart-user", {
        language: "en",
      });
      persistentService.updateWorkspaceSettings("restart-workspace", {
        accentColor: "#7c3aed",
      });

      const restoredService = new SettingsService({
        persistencePath: statePath,
      });
      expect(restoredService.getUserPreferences("restart-user").language).toBe(
        "en",
      );
      expect(
        restoredService.getWorkspaceSettings("restart-workspace").accentColor,
      ).toBe("#7c3aed");

      const invalidTarget = path.join(temporaryRoot, "directory-target");
      fs.mkdirSync(invalidTarget);
      const failingService = new SettingsService({
        persistencePath: invalidTarget,
      });
      const failingApp = buildServer({ settingsService: failingService });
      await failingApp.ready();
      try {
        const failed = await failingApp.inject({
          method: "PATCH",
          url: "/api/settings/workspace",
          headers: {
            ...ADMIN_AUTHORIZATION,
            "x-user-role": "admin",
            "x-workspace-id": "failed-workspace",
          },
          payload: { accentColor: "#db2777" },
        });
        expect(failed.statusCode).toBe(500);
        expect(
          failingService.getWorkspaceSettings("failed-workspace").accentColor,
        ).toBe("#356c58");
      } finally {
        await failingApp.close();
      }
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("returns real infrastructure report with latencies and sanitized about info", async () => {
    const infraRes = await app.inject({
      method: "GET",
      url: "/api/settings/infrastructure",
    });
    expect(infraRes.statusCode).toBe(200);
    const infra = infraRes.json();
    expect(infra.mode).toBe("local-first");
    expect(infra.services).toHaveLength(4);
    expect(infra.services[0].key).toBe("fastify");
    expect(infra.services[0].status).toBe("operational");

    const aboutRes = await app.inject({
      method: "GET",
      url: "/api/settings/about",
    });
    expect(aboutRes.statusCode).toBe(200);
    expect(aboutRes.json().name).toBe("MeetStack");
    expect(JSON.stringify(aboutRes.json())).not.toContain("SECRET");
  });
});
