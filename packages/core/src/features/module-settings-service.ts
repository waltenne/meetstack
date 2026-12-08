import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  PRESENTATION_MODULE_SETTINGS_DEFAULTS,
  PresentationModuleSettingsSchema,
  type PresentationModuleSettings,
  type PresentationSource,
} from "@meetstack/contracts";

export class ModuleSettingsConflictError extends Error {}
export class ModuleSettingsNotFoundError extends Error {}

export interface ModuleSettingsAuditEvent {
  id: string;
  moduleKey: string;
  scopeType: "GLOBAL" | "WORKSPACE";
  scopeId: string;
  previousState: PresentationModuleSettings;
  newState: PresentationModuleSettings;
  actorId: string;
  actorRole: string;
  reason: string;
  version: number;
  createdAt: string;
}

interface StoredSettings {
  settings: PresentationModuleSettings;
  version: number;
  updatedAt: string;
}

interface PersistedState {
  records: Record<string, StoredSettings>;
  audit: ModuleSettingsAuditEvent[];
}

const recordKey = (moduleKey: string, scopeType: string, scopeId: string) =>
  `${moduleKey}::${scopeType}::${scopeId}`;

export class ModuleSettingsService {
  private records = new Map<string, StoredSettings>();
  private audit: ModuleSettingsAuditEvent[] = [];

  constructor(
    private readonly persistencePath: string | null = null,
    private readonly onChanged?: (event: ModuleSettingsAuditEvent) => void,
  ) {
    this.load();
    const key = recordKey("presentations", "GLOBAL", "global");
    if (!this.records.has(key)) {
      this.records.set(key, {
        settings: structuredClone(PRESENTATION_MODULE_SETTINGS_DEFAULTS),
        version: 1,
        updatedAt: new Date().toISOString(),
      });
      this.persist();
    }
  }

  hasSchema(moduleKey: string): boolean {
    return moduleKey === "presentations";
  }

  get(moduleKey: string, workspaceId?: string) {
    if (!this.hasSchema(moduleKey)) throw new ModuleSettingsNotFoundError();
    const global = this.records.get(recordKey(moduleKey, "GLOBAL", "global"))!;
    const workspace = workspaceId
      ? this.records.get(recordKey(moduleKey, "WORKSPACE", workspaceId))
      : undefined;
    const effective = workspace
      ? {
          ...global.settings,
          sources: Object.fromEntries(
            Object.entries(global.settings.sources).map(([source, value]) => [
              source,
              {
                enabled:
                  value.enabled &&
                  workspace.settings.sources[source as PresentationSource]
                    .enabled,
              },
            ]),
          ) as PresentationModuleSettings["sources"],
          existingPresentationPolicy:
            global.settings.existingPresentationPolicy,
        }
      : global.settings;
    return { global, workspace: workspace ?? null, effective };
  }

  update(input: {
    moduleKey: string;
    scopeType: "GLOBAL" | "WORKSPACE";
    scopeId: string;
    settings: PresentationModuleSettings;
    expectedVersion: number;
    reason: string;
    actorId: string;
    actorRole: string;
  }) {
    if (!this.hasSchema(input.moduleKey))
      throw new ModuleSettingsNotFoundError();
    const parsed = PresentationModuleSettingsSchema.parse(input.settings);
    const key = recordKey(input.moduleKey, input.scopeType, input.scopeId);
    const current = this.records.get(key) ?? {
      settings: structuredClone(PRESENTATION_MODULE_SETTINGS_DEFAULTS),
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    if (current.version !== input.expectedVersion)
      throw new ModuleSettingsConflictError(
        "Module settings were changed by another administrator",
      );
    const next = {
      settings: parsed,
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    };
    const event: ModuleSettingsAuditEvent = {
      id: randomUUID(),
      moduleKey: input.moduleKey,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      previousState: current.settings,
      newState: parsed,
      actorId: input.actorId,
      actorRole: input.actorRole,
      reason: input.reason,
      version: next.version,
      createdAt: next.updatedAt,
    };
    this.records.set(key, next);
    this.audit.push(event);
    this.persist();
    this.onChanged?.(event);
    return next;
  }

  isSourceEnabled(source: PresentationSource, workspaceId?: string): boolean {
    return this.get("presentations", workspaceId).effective.sources[source]
      .enabled;
  }

  getHistory(moduleKey: string) {
    return this.audit
      .filter((event) => event.moduleKey === moduleKey)
      .slice()
      .reverse();
  }

  private load() {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) return;
    try {
      const value = JSON.parse(
        fs.readFileSync(this.persistencePath, "utf8"),
      ) as PersistedState;
      for (const [key, record] of Object.entries(value.records ?? {})) {
        const parsed = PresentationModuleSettingsSchema.safeParse(
          record.settings,
        );
        if (parsed.success)
          this.records.set(key, { ...record, settings: parsed.data });
      }
      if (Array.isArray(value.audit)) this.audit = value.audit;
    } catch {
      // Invalid persisted state is retained on disk and safe defaults are used in memory.
    }
  }

  private persist() {
    if (!this.persistencePath) return;
    const directory = path.dirname(this.persistencePath);
    fs.mkdirSync(directory, { recursive: true });
    const temporary = `${this.persistencePath}.tmp`;
    fs.writeFileSync(
      temporary,
      JSON.stringify(
        {
          records: Object.fromEntries(this.records),
          audit: this.audit.slice(-1000),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    fs.renameSync(temporary, this.persistencePath);
  }
}
