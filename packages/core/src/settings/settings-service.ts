import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  UpdateUserPreferencesInput,
  UpdateWorkspaceSettingsInput,
  UserPreferences,
  UserPreferencesSchema,
  WorkspaceSettings,
  WorkspaceSettingsSchema,
} from "@meetstack/contracts";
import { SettingsRegistry } from "./settings-registry.js";

export interface SettingsAuditEntry {
  id: string;
  scope: "USER" | "WORKSPACE" | "SYSTEM";
  targetId: string;
  actorId: string;
  actorRole: string;
  action: string;
  summary: string;
  timestamp: string;
}

interface PersistedSettingsState {
  preferencesByUser: Record<string, UserPreferences>;
  workspaceSettings: Record<string, WorkspaceSettings>;
  auditEntries: SettingsAuditEntry[];
}

export interface SettingsServiceOptions {
  registry?: SettingsRegistry;
  persistencePath?: string | null;
}

export class SettingsService {
  readonly registry: SettingsRegistry;
  private readonly persistencePath: string | null;
  private readonly preferencesByUser = new Map<string, UserPreferences>();
  private readonly workspaceSettings = new Map<string, WorkspaceSettings>();
  private readonly auditEntries: SettingsAuditEntry[] = [];

  constructor(options: SettingsServiceOptions = {}) {
    this.registry = options.registry ?? new SettingsRegistry();

    const isTestRuntime =
      process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    if (options.persistencePath === null) {
      this.persistencePath = null;
    } else if (options.persistencePath !== undefined) {
      this.persistencePath = options.persistencePath;
    } else if (isTestRuntime) {
      this.persistencePath = null;
    } else {
      this.persistencePath = path.resolve(
        process.cwd(),
        ".meetstack/settings-state.json",
      );
    }

    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) return;
    try {
      const raw = fs.readFileSync(this.persistencePath, "utf-8");
      const parsed = JSON.parse(raw) as PersistedSettingsState;
      if (parsed.preferencesByUser) {
        for (const [uid, prefs] of Object.entries(parsed.preferencesByUser)) {
          this.preferencesByUser.set(uid, UserPreferencesSchema.parse(prefs));
        }
      }
      if (parsed.workspaceSettings) {
        for (const [wid, ws] of Object.entries(parsed.workspaceSettings)) {
          this.workspaceSettings.set(wid, WorkspaceSettingsSchema.parse(ws));
        }
      }
      if (Array.isArray(parsed.auditEntries)) {
        this.auditEntries.push(...parsed.auditEntries);
      }
    } catch {
      // Ignore corrupt local file and use defaults.
    }
  }

  private persistToDisk(): void {
    if (!this.persistencePath) return;
    fs.mkdirSync(path.dirname(this.persistencePath), { recursive: true });
    const payload: PersistedSettingsState = {
      preferencesByUser: Object.fromEntries(this.preferencesByUser.entries()),
      workspaceSettings: Object.fromEntries(this.workspaceSettings.entries()),
      auditEntries: this.auditEntries.slice(-500),
    };
    const temporaryPath = `${this.persistencePath}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(
        temporaryPath,
        JSON.stringify(payload, null, 2),
        "utf-8",
      );
      fs.renameSync(temporaryPath, this.persistencePath);
    } catch (error) {
      try {
        fs.unlinkSync(temporaryPath);
      } catch {
        // The temporary file may not have been created.
      }
      throw error;
    }
  }

  getUserPreferences(userId = "default-user"): UserPreferences {
    const existing = this.preferencesByUser.get(userId);
    if (existing) return existing;
    const defaults = UserPreferencesSchema.parse({});
    this.preferencesByUser.set(userId, defaults);
    return defaults;
  }

  updateUserPreferences(
    userId = "default-user",
    input: UpdateUserPreferencesInput,
  ): UserPreferences {
    const previous = this.preferencesByUser.get(userId);
    const current = this.getUserPreferences(userId);
    const next = UserPreferencesSchema.parse({
      ...current,
      ...input,
      updatedAt: new Date().toISOString(),
    });
    this.preferencesByUser.set(userId, next);
    try {
      this.persistToDisk();
    } catch (error) {
      if (previous) this.preferencesByUser.set(userId, previous);
      else this.preferencesByUser.delete(userId);
      throw error;
    }
    return next;
  }

  resetUserPreferences(userId = "default-user"): UserPreferences {
    const previous = this.preferencesByUser.get(userId);
    const defaults = UserPreferencesSchema.parse({
      updatedAt: new Date().toISOString(),
    });
    this.preferencesByUser.set(userId, defaults);
    try {
      this.persistToDisk();
    } catch (error) {
      if (previous) this.preferencesByUser.set(userId, previous);
      else this.preferencesByUser.delete(userId);
      throw error;
    }
    return defaults;
  }

  getWorkspaceSettings(workspaceId = "default"): WorkspaceSettings {
    const existing = this.workspaceSettings.get(workspaceId);
    if (existing) return existing;
    const defaults = WorkspaceSettingsSchema.parse({ workspaceId });
    this.workspaceSettings.set(workspaceId, defaults);
    return defaults;
  }

  updateWorkspaceSettings(
    workspaceId = "default",
    input: UpdateWorkspaceSettingsInput,
    actor: { actorId: string; actorRole: string } = {
      actorId: "admin",
      actorRole: "admin",
    },
  ): WorkspaceSettings {
    const previous = this.workspaceSettings.get(workspaceId);
    const current = this.getWorkspaceSettings(workspaceId);
    const next = WorkspaceSettingsSchema.parse({
      ...current,
      ...input,
      workspaceId,
      updatedBy: actor.actorId,
      updatedAt: new Date().toISOString(),
    });
    this.workspaceSettings.set(workspaceId, next);
    this.auditEntries.push({
      id: randomUUID(),
      scope: "WORKSPACE",
      targetId: workspaceId,
      actorId: actor.actorId,
      actorRole: actor.actorRole,
      action: "WORKSPACE_SETTINGS_UPDATED",
      summary: `Workspace '${next.name}' settings updated`,
      timestamp: next.updatedAt,
    });
    try {
      this.persistToDisk();
    } catch (error) {
      this.auditEntries.pop();
      if (previous) this.workspaceSettings.set(workspaceId, previous);
      else this.workspaceSettings.delete(workspaceId);
      throw error;
    }
    return next;
  }

  getAuditEntries(): SettingsAuditEntry[] {
    return [...this.auditEntries].reverse();
  }
}
