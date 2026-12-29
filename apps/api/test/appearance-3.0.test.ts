import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { SettingsService } from "@meetstack/core/server";
import { UserPreferencesSchema } from "@meetstack/contracts";
import { buildServer } from "../src/server.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
  type TestAuthSession,
} from "./helpers/auth-test-helper.js";

describe("Appearance 3.0 settings persistence", () => {
  let app: FastifyInstance;
  let admin: TestAuthSession;
  let previousNodeEnv: string | undefined;

  beforeEach(async () => {
    previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "test";
    app = buildServer();
    await app.ready();
    admin = await bootstrapAdminSession(app);
  });

  afterEach(async () => {
    await app.close();
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it("migrates legacy stored preferences and workspace defaults without resetting data", () => {
    const temporaryRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "meetstack-appearance-migration-"),
    );
    const statePath = path.join(temporaryRoot, "settings.json");
    const defaults = UserPreferencesSchema.parse({});
    const legacyPreferences: Record<string, unknown> = {
      ...defaults,
      theme: "light",
      accentColor: "#2563eb",
      density: "compact",
      language: "en",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    delete legacyPreferences.themeFamily;
    fs.writeFileSync(
      statePath,
      JSON.stringify({
        preferencesByUser: { "legacy-user": legacyPreferences },
        workspaceSettings: {
          default: {
            workspaceId: "default",
            name: "Legacy Workspace",
            description: "Preserved",
            defaultLanguage: "pt-BR",
            defaultTimezone: "America/Sao_Paulo",
            accentColor: "#356c58",
            updatedBy: "admin",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        },
        auditEntries: [],
      }),
    );
    try {
      const service = new SettingsService({ persistencePath: statePath });
      const migrated = service.getUserPreferences("legacy-user");
      expect(migrated.themeFamily).toBe("original");
      expect(migrated.theme).toBe("light");
      expect(migrated.accentColor).toBe("#2563eb");
      expect(migrated.density).toBe("compact");
      expect(migrated.language).toBe("en");

      const workspace = service.getWorkspaceSettings("default");
      expect(workspace.name).toBe("Legacy Workspace");
      expect(workspace.defaultThemeFamily).toBe("original");
      expect(workspace.defaultAppearanceMode).toBe("dark");
      expect(workspace.accentColor).toBe("#356c58");
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("persists appearance preferences with partial patches without resetting unrelated fields", async () => {
    const first = await app.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: admin.headers,
      payload: {
        themeFamily: "graphite",
        theme: "system",
        accentColor: "#2563eb",
        density: "spacious",
        motion: "reduced",
        highContrast: true,
        language: "en",
      },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      themeFamily: "graphite",
      theme: "system",
      accentColor: "#2563eb",
      density: "spacious",
      motion: "reduced",
      highContrast: true,
      language: "en",
    });

    const partial = await app.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: admin.headers,
      payload: { accentColor: null },
    });
    expect(partial.statusCode).toBe(200);
    expect(partial.json()).toMatchObject({
      themeFamily: "graphite",
      theme: "system",
      accentColor: null,
      density: "spacious",
      motion: "reduced",
      highContrast: true,
      language: "en",
    });

    const reset = await app.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
      headers: admin.headers,
    });
    expect(reset.statusCode).toBe(200);
    expect(reset.json()).toMatchObject({
      themeFamily: null,
      theme: null,
      accentColor: null,
      density: "comfortable",
    });

    const invalid = await app.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: admin.headers,
      payload: { themeFamily: "neon" },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("lets authorized admins configure workspace visual defaults with audit and preserves partial fields", async () => {
    const viewer = await createAndLoginRoleUser(app, admin, {
      name: "Default Viewer",
      email: "defaults-viewer@meetstack.test",
      password: "ViewerPass#2026!",
      role: "viewer",
    });
    const denied = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: viewer.headers,
      payload: { defaultThemeFamily: "midnight" },
    });
    expect(denied.statusCode).toBe(403);

    const named = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: { name: "Brand Workspace" },
    });
    expect(named.statusCode).toBe(200);

    const updated = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: {
        defaultThemeFamily: "midnight",
        defaultAppearanceMode: "system",
        accentColor: "#0891b2",
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      name: "Brand Workspace",
      defaultThemeFamily: "midnight",
      defaultAppearanceMode: "system",
      accentColor: "#0891b2",
    });

    const fetched = await app.inject({
      method: "GET",
      url: "/api/settings/workspace",
      headers: admin.headers,
    });
    expect(fetched.json().defaultThemeFamily).toBe("midnight");
    expect(fetched.json().defaultAppearanceMode).toBe("system");
    expect(fetched.json().accentColor).toBe("#0891b2");

    const audit = await app.inject({
      method: "GET",
      url: "/api/settings/audit",
      headers: admin.headers,
    });
    expect(audit.statusCode).toBe(200);
    expect(
      audit
        .json()
        .events.some(
          (event: { action?: string; category?: string }) =>
            event.category === "workspace" &&
            event.action === "WORKSPACE_SETTINGS_UPDATED",
        ),
    ).toBe(true);
  });
});
