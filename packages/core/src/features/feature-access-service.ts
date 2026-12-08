import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  AdminFeatureSummary,
  AvailabilityMode,
  DisablePolicy,
  FeatureAuditAction,
  FeatureAuditEvent,
  FeatureConfiguration,
  FeatureDecision,
  FeatureDefinition,
  FeatureImpact,
  FeatureScopeType,
  KillSwitchInput,
  LifecycleStatus,
  RollbackFeatureInput,
  UpdateFeatureConfigurationInput,
  UserCapabilities,
  WorkspaceFeatureOverrideInput,
} from "@meetstack/contracts";
import { FeatureRegistry } from "./feature-registry.js";

export class FeatureNotFoundError extends Error {
  constructor(featureKey: string) {
    super(`Feature '${featureKey}' is not registered`);
    this.name = "FeatureNotFoundError";
  }
}

export class SystemCriticalFeatureError extends Error {
  constructor(featureKey: string) {
    super(
      `Feature '${featureKey}' is system-critical and cannot be disabled or placed in maintenance`,
    );
    this.name = "SystemCriticalFeatureError";
  }
}

export interface FeatureResolutionContext {
  workspaceId?: string;
  environment?: string;
  userId?: string;
  role?: string;
  isInternalTester?: boolean;
  operation?: string;
  isActiveSession?: boolean;
}

export interface FeatureActor {
  actorId: string;
  actorRole: string;
}

export interface FeatureAccessServiceOptions {
  registry?: FeatureRegistry;
  environment?: string;
  killSwitchFeatures?: string[];
  persistencePath?: string | null;
  activeSessionsProvider?: (featureKey: string) => number;
  onConfigurationChanged?: (event: FeatureAuditEvent) => void;
}

interface PersistedFeatureState {
  version: number;
  configurations: FeatureConfiguration[];
  auditEvents: FeatureAuditEvent[];
}

function resolveDefaultEnvironment(nodeEnv?: string): string {
  switch (nodeEnv) {
    case "production":
      return "production";
    case "test":
      return "testing";
    default:
      return "development";
  }
}

function configKey(
  featureKey: string,
  scopeType: FeatureScopeType,
  scopeId: string,
): string {
  return `${featureKey}::${scopeType}::${scopeId}`;
}

export class FeatureAccessService {
  readonly registry: FeatureRegistry;
  private readonly environment: string;
  private readonly envKillSwitches: Set<string>;
  private readonly persistencePath: string | null;
  private readonly activeSessionsProvider?: (featureKey: string) => number;
  private readonly onConfigurationChanged?: (event: FeatureAuditEvent) => void;

  private readonly configurations = new Map<string, FeatureConfiguration>();
  private readonly auditEvents: FeatureAuditEvent[] = [];
  private readonly decisionCache = new Map<string, FeatureDecision>();
  private configVersion = 1;

  constructor(options: FeatureAccessServiceOptions = {}) {
    this.registry = options.registry ?? new FeatureRegistry();
    this.environment =
      options.environment ?? resolveDefaultEnvironment(process.env.NODE_ENV);
    const envKillRaw =
      options.killSwitchFeatures ??
      (process.env.MEETSTACK_KILL_SWITCH_FEATURES ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    this.envKillSwitches = new Set(envKillRaw);
    this.activeSessionsProvider = options.activeSessionsProvider;
    this.onConfigurationChanged = options.onConfigurationChanged;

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
        ".meetstack/features-state.json",
      );
    }

    this.seedDefaults();
    this.loadFromDisk();
  }

  private seedDefaults(): void {
    const now = new Date().toISOString();
    for (const def of this.registry.list()) {
      const key = configKey(def.key, "GLOBAL", "global");
      if (!this.configurations.has(key)) {
        this.configurations.set(key, {
          featureKey: def.key,
          scopeType: "GLOBAL",
          scopeId: "global",
          availabilityMode: def.defaultAvailability,
          lifecycleStatus: def.lifecycleStatus,
          maintenanceMessage: null,
          killSwitchActive: false,
          disablePolicy: "graceful",
          allowedRoles: [],
          allowedUserIds: [],
          internalTesters: [],
          blockedOperations: [],
          rolloutPercentage: 100,
          updatedBy: "system",
          updatedAt: now,
          version: 1,
          reason: "Initial registry default",
        });
      }
    }
  }

  private loadFromDisk(): void {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) return;
    try {
      const raw = fs.readFileSync(this.persistencePath, "utf-8");
      const parsed = JSON.parse(raw) as PersistedFeatureState;
      if (typeof parsed.version === "number") {
        this.configVersion = Math.max(this.configVersion, parsed.version);
      }
      if (Array.isArray(parsed.configurations)) {
        for (const cfg of parsed.configurations) {
          if (this.registry.has(cfg.featureKey)) {
            this.configurations.set(
              configKey(cfg.featureKey, cfg.scopeType, cfg.scopeId),
              cfg,
            );
          }
        }
      }
      if (Array.isArray(parsed.auditEvents)) {
        this.auditEvents.push(...parsed.auditEvents);
      }
    } catch {
      // Ignore corrupt local persistence file and fall back to registry defaults.
    }
  }

  private persistToDisk(): void {
    if (!this.persistencePath) return;
    try {
      const dir = path.dirname(this.persistencePath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedFeatureState = {
        version: this.configVersion,
        configurations: Array.from(this.configurations.values()),
        auditEvents: this.auditEvents.slice(-500),
      };
      fs.writeFileSync(
        this.persistencePath,
        JSON.stringify(payload, null, 2),
        "utf-8",
      );
    } catch {
      // Non-fatal persistence error; in-memory state remains authoritative.
    }
  }

  private invalidateCache(): void {
    this.configVersion += 1;
    this.decisionCache.clear();
  }

  getEnvironment(): string {
    return this.environment;
  }

  getVersion(): number {
    return this.configVersion;
  }

  getActiveSessionsCount(featureKey: string): number {
    return this.activeSessionsProvider
      ? this.activeSessionsProvider(featureKey)
      : 0;
  }

  getConfiguration(
    featureKey: string,
    scopeType: FeatureScopeType = "GLOBAL",
    scopeId = "global",
  ): FeatureConfiguration {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }
    const existing = this.configurations.get(
      configKey(featureKey, scopeType, scopeId),
    );
    if (existing) return existing;

    if (scopeType === "GLOBAL") {
      this.seedDefaults();
      return this.configurations.get(
        configKey(featureKey, "GLOBAL", "global"),
      )!;
    }
    return this.getConfiguration(featureKey, "GLOBAL", "global");
  }

  getWorkspaceOverrides(featureKey: string): FeatureConfiguration[] {
    return Array.from(this.configurations.values()).filter(
      (cfg) => cfg.featureKey === featureKey && cfg.scopeType === "WORKSPACE",
    );
  }

  resolveAccess(
    featureKey: string,
    context: FeatureResolutionContext = {},
  ): FeatureDecision {
    const workspaceId = context.workspaceId ?? "default";
    const environment = context.environment ?? this.environment;
    const userId = context.userId ?? "anonymous";
    const role = context.role ?? "user";
    const isInternalTester = Boolean(context.isInternalTester);
    const operation = context.operation ?? "";
    const isActiveSession = Boolean(context.isActiveSession);

    const cacheKey = [
      this.configVersion,
      featureKey,
      workspaceId,
      environment,
      userId,
      role,
      isInternalTester ? "1" : "0",
      operation,
      isActiveSession ? "1" : "0",
    ].join("|");

    const cached = this.decisionCache.get(cacheKey);
    if (cached) return cached;

    const decision = this.computeDecision(
      featureKey,
      {
        workspaceId,
        environment,
        userId,
        role,
        isInternalTester,
        operation: operation || undefined,
        isActiveSession,
      },
      new Set<string>(),
    );
    this.decisionCache.set(cacheKey, decision);
    return decision;
  }

  private computeDecision(
    featureKey: string,
    context: Required<
      Pick<
        FeatureResolutionContext,
        | "workspaceId"
        | "environment"
        | "userId"
        | "role"
        | "isInternalTester"
        | "isActiveSession"
      >
    > & { operation?: string },
    visited: Set<string>,
  ): FeatureDecision {
    const def = this.registry.get(featureKey);
    if (!def) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: false,
        reasonCode: "FEATURE_NOT_FOUND",
        availabilityMode: "DISABLED",
        lifecycleStatus: "PLANNED",
        effectiveScope: "GLOBAL",
        maintenanceMessage: null,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: false,
        disablePolicy: "graceful",
        gracefulActiveSessions: false,
      };
    }

    if (visited.has(featureKey)) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: false,
        reasonCode: "FEATURE_DEPENDENCY_DISABLED",
        availabilityMode: "DISABLED",
        lifecycleStatus: def.lifecycleStatus,
        effectiveScope: "GLOBAL",
        maintenanceMessage: null,
        blockedByKey: featureKey,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy: "graceful",
        gracefulActiveSessions: false,
      };
    }
    visited.add(featureKey);

    const globalConfig = this.getConfiguration(featureKey, "GLOBAL", "global");
    const envConfig = this.configurations.get(
      configKey(featureKey, "ENVIRONMENT", context.environment),
    );
    const workspaceConfig = this.configurations.get(
      configKey(featureKey, "WORKSPACE", context.workspaceId),
    );

    const lifecycleStatus: LifecycleStatus =
      globalConfig.lifecycleStatus ?? def.lifecycleStatus;
    const killSwitchActive =
      this.envKillSwitches.has(featureKey) || globalConfig.killSwitchActive;

    // 1. Emergency Kill Switch
    if (killSwitchActive) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: false,
        reasonCode: "FEATURE_KILL_SWITCH_ACTIVE",
        availabilityMode: "DISABLED",
        lifecycleStatus,
        effectiveScope: "GLOBAL",
        maintenanceMessage: globalConfig.maintenanceMessage,
        blockedByKey: null,
        killSwitchActive: true,
        isSystemCritical: def.isSystemCritical,
        disablePolicy: "immediate",
        gracefulActiveSessions: false,
      };
    }

    // Effective global/env mode (global DISABLED cannot be bypassed)
    const baseMode =
      envConfig?.availabilityMode ?? globalConfig.availabilityMode;
    const disablePolicy =
      workspaceConfig?.disablePolicy ??
      envConfig?.disablePolicy ??
      globalConfig.disablePolicy;

    // 2. Global DISABLED
    if (baseMode === "DISABLED") {
      const gracefulAllowed =
        context.isActiveSession && disablePolicy === "graceful";
      return {
        featureKey,
        allowed: gracefulAllowed,
        visibleInNavigation: false,
        reasonCode: gracefulAllowed ? "FEATURE_ENABLED" : "FEATURE_DISABLED",
        availabilityMode: "DISABLED",
        lifecycleStatus,
        effectiveScope: envConfig ? "ENVIRONMENT" : "GLOBAL",
        maintenanceMessage: globalConfig.maintenanceMessage,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: gracefulAllowed,
      };
    }

    // 3. Parent & Dependency resolution
    if (def.parentKey) {
      const parentDecision = this.computeDecision(
        def.parentKey,
        context,
        new Set(visited),
      );
      if (!parentDecision.allowed) {
        return {
          featureKey,
          allowed: false,
          visibleInNavigation: false,
          reasonCode:
            parentDecision.reasonCode === "FEATURE_KILL_SWITCH_ACTIVE"
              ? "FEATURE_KILL_SWITCH_ACTIVE"
              : "FEATURE_PARENT_DISABLED",
          availabilityMode: parentDecision.availabilityMode,
          lifecycleStatus,
          effectiveScope: parentDecision.effectiveScope,
          maintenanceMessage: parentDecision.maintenanceMessage,
          blockedByKey: parentDecision.blockedByKey ?? def.parentKey,
          killSwitchActive: parentDecision.killSwitchActive,
          isSystemCritical: def.isSystemCritical,
          disablePolicy,
          gracefulActiveSessions: false,
        };
      }
    }

    for (const depKey of def.dependencies) {
      if (depKey === def.parentKey) continue;
      const depDecision = this.computeDecision(
        depKey,
        context,
        new Set(visited),
      );
      if (!depDecision.allowed) {
        return {
          featureKey,
          allowed: false,
          visibleInNavigation: false,
          reasonCode: "FEATURE_DEPENDENCY_DISABLED",
          availabilityMode: depDecision.availabilityMode,
          lifecycleStatus,
          effectiveScope: depDecision.effectiveScope,
          maintenanceMessage: depDecision.maintenanceMessage,
          blockedByKey: depDecision.blockedByKey ?? depKey,
          killSwitchActive: depDecision.killSwitchActive,
          isSystemCritical: def.isSystemCritical,
          disablePolicy,
          gracefulActiveSessions: false,
        };
      }
    }

    // 4. Global Maintenance (cannot be bypassed by workspace override)
    if (baseMode === "MAINTENANCE") {
      const gracefulAllowed =
        context.isActiveSession && disablePolicy === "graceful";
      return {
        featureKey,
        allowed: gracefulAllowed,
        visibleInNavigation: false,
        reasonCode: gracefulAllowed ? "FEATURE_ENABLED" : "FEATURE_MAINTENANCE",
        availabilityMode: "MAINTENANCE",
        lifecycleStatus,
        effectiveScope: envConfig ? "ENVIRONMENT" : "GLOBAL",
        maintenanceMessage:
          envConfig?.maintenanceMessage ?? globalConfig.maintenanceMessage,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: gracefulAllowed,
      };
    }

    // 5. Workspace override (cannot bypass global DISABLED or MAINTENANCE)
    const effectiveConfig = workspaceConfig ?? envConfig ?? globalConfig;
    const effectiveScope: FeatureScopeType = workspaceConfig
      ? "WORKSPACE"
      : envConfig
        ? "ENVIRONMENT"
        : "GLOBAL";
    const effectiveMode = effectiveConfig.availabilityMode;

    if (effectiveMode === "DISABLED") {
      const gracefulAllowed =
        context.isActiveSession && disablePolicy === "graceful";
      return {
        featureKey,
        allowed: gracefulAllowed,
        visibleInNavigation: false,
        reasonCode: gracefulAllowed
          ? "FEATURE_ENABLED"
          : effectiveScope === "WORKSPACE"
            ? "FEATURE_WORKSPACE_DISABLED"
            : "FEATURE_DISABLED",
        availabilityMode: "DISABLED",
        lifecycleStatus,
        effectiveScope,
        maintenanceMessage: effectiveConfig.maintenanceMessage,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: gracefulAllowed,
      };
    }

    if (effectiveMode === "MAINTENANCE") {
      const gracefulAllowed =
        context.isActiveSession && disablePolicy === "graceful";
      return {
        featureKey,
        allowed: gracefulAllowed,
        visibleInNavigation: false,
        reasonCode: gracefulAllowed ? "FEATURE_ENABLED" : "FEATURE_MAINTENANCE",
        availabilityMode: "MAINTENANCE",
        lifecycleStatus,
        effectiveScope,
        maintenanceMessage: effectiveConfig.maintenanceMessage,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: gracefulAllowed,
      };
    }

    // 6. Internal Tester Check
    if (effectiveMode === "INTERNAL") {
      const isTester =
        context.isInternalTester ||
        context.role === "internal_tester" ||
        effectiveConfig.internalTesters.includes(context.userId) ||
        globalConfig.internalTesters.includes(context.userId);

      if (!isTester) {
        return {
          featureKey,
          allowed: false,
          visibleInNavigation: false,
          reasonCode: "FEATURE_INTERNAL_ONLY",
          availabilityMode: "INTERNAL",
          lifecycleStatus,
          effectiveScope,
          maintenanceMessage: null,
          blockedByKey: null,
          killSwitchActive: false,
          isSystemCritical: def.isSystemCritical,
          disablePolicy,
          gracefulActiveSessions: false,
        };
      }
    }

    // 7. RBAC / User Allowlist
    const allowedRoles =
      effectiveConfig.allowedRoles.length > 0
        ? effectiveConfig.allowedRoles
        : globalConfig.allowedRoles;
    if (allowedRoles.length > 0 && !allowedRoles.includes(context.role)) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: false,
        reasonCode: "FEATURE_ACCESS_DENIED",
        availabilityMode: effectiveMode,
        lifecycleStatus,
        effectiveScope,
        maintenanceMessage: null,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: false,
      };
    }

    const allowedUserIds =
      effectiveConfig.allowedUserIds.length > 0
        ? effectiveConfig.allowedUserIds
        : globalConfig.allowedUserIds;
    if (allowedUserIds.length > 0 && !allowedUserIds.includes(context.userId)) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: false,
        reasonCode: "FEATURE_ACCESS_DENIED",
        availabilityMode: effectiveMode,
        lifecycleStatus,
        effectiveScope,
        maintenanceMessage: null,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: false,
      };
    }

    // 8. Operation-level restriction
    if (
      context.operation &&
      effectiveConfig.blockedOperations.includes(context.operation)
    ) {
      return {
        featureKey,
        allowed: false,
        visibleInNavigation: true,
        reasonCode: "FEATURE_OPERATION_RESTRICTED",
        availabilityMode: effectiveMode,
        lifecycleStatus,
        effectiveScope,
        maintenanceMessage: null,
        blockedByKey: null,
        killSwitchActive: false,
        isSystemCritical: def.isSystemCritical,
        disablePolicy,
        gracefulActiveSessions: false,
      };
    }

    return {
      featureKey,
      allowed: true,
      visibleInNavigation: true,
      reasonCode: "FEATURE_ENABLED",
      availabilityMode: effectiveMode,
      lifecycleStatus,
      effectiveScope,
      maintenanceMessage: null,
      blockedByKey: null,
      killSwitchActive: false,
      isSystemCritical: def.isSystemCritical,
      disablePolicy,
      gracefulActiveSessions: false,
    };
  }

  getUserCapabilities(
    context: FeatureResolutionContext = {},
  ): UserCapabilities {
    const features: Record<string, FeatureDecision> = {};
    for (const def of this.registry.list()) {
      features[def.key] = this.resolveAccess(def.key, context);
    }
    return {
      workspaceId: context.workspaceId ?? "default",
      environment: context.environment ?? this.environment,
      role: context.role ?? "user",
      isInternalTester: Boolean(context.isInternalTester),
      version: this.configVersion,
      generatedAt: new Date().toISOString(),
      features,
    };
  }

  listAdminSummaries(workspaceId = "default"): AdminFeatureSummary[] {
    return this.registry.list().map((definition) => {
      const configuration = this.getConfiguration(
        definition.key,
        "GLOBAL",
        "global",
      );
      const effectiveDecision = this.resolveAccess(definition.key, {
        workspaceId,
        environment: this.environment,
        role: "admin",
        isInternalTester: true,
      });
      return {
        definition,
        configuration,
        effectiveDecision,
        workspaceOverrides: this.getWorkspaceOverrides(definition.key),
        activeSessionsCount: this.getActiveSessionsCount(definition.key),
      };
    });
  }

  getImpact(featureKey: string): FeatureImpact {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }

    const directDependents = this.registry.getDirectDependents(featureKey);
    const transitiveDependents =
      this.registry.getTransitiveDependents(featureKey);

    const affectedKeys = [featureKey, ...transitiveDependents];
    const affectedRoutes = new Set<string>();
    const affectedApiPrefixes = new Set<string>();
    const affectedWsNamespaces = new Set<string>();
    let activeSessionsCount = 0;

    for (const key of affectedKeys) {
      const item = this.registry.get(key);
      if (!item) continue;
      item.routePrefixes.forEach((r) => affectedRoutes.add(r));
      item.apiPrefixes.forEach((a) => affectedApiPrefixes.add(a));
      item.wsNamespaces.forEach((w) => affectedWsNamespaces.add(w));
      activeSessionsCount += this.getActiveSessionsCount(key);
    }

    const workspaceOverridesCount =
      this.getWorkspaceOverrides(featureKey).length;

    let riskLevel: FeatureImpact["riskLevel"] = "LOW";
    if (def.isSystemCritical) {
      riskLevel = "CRITICAL";
    } else if (activeSessionsCount > 0 || transitiveDependents.length >= 3) {
      riskLevel = "HIGH";
    } else if (transitiveDependents.length > 0 || workspaceOverridesCount > 0) {
      riskLevel = "MEDIUM";
    }

    return {
      featureKey,
      directDependents,
      transitiveDependents,
      affectedRoutes: Array.from(affectedRoutes),
      affectedApiPrefixes: Array.from(affectedApiPrefixes),
      affectedWsNamespaces: Array.from(affectedWsNamespaces),
      activeSessionsCount,
      workspaceOverridesCount,
      isSystemCritical: def.isSystemCritical,
      recommendedDisablePolicy:
        activeSessionsCount > 0 ? "graceful" : "immediate",
      riskLevel,
    };
  }

  private assertCanMutate(
    def: FeatureDefinition,
    availabilityMode?: AvailabilityMode,
  ): void {
    if (
      def.isSystemCritical &&
      (availabilityMode === "DISABLED" || availabilityMode === "MAINTENANCE")
    ) {
      throw new SystemCriticalFeatureError(def.key);
    }
  }

  private mapAvailabilityAction(
    mode: AvailabilityMode,
    previousMode?: AvailabilityMode,
  ): FeatureAuditAction {
    if (previousMode !== mode) {
      switch (mode) {
        case "ENABLED":
          return "ENABLED";
        case "DISABLED":
          return "DISABLED";
        case "INTERNAL":
          return "INTERNAL_ONLY";
        case "MAINTENANCE":
          return "MAINTENANCE";
      }
    }
    return "UPDATED";
  }

  updateConfiguration(
    featureKey: string,
    input: UpdateFeatureConfigurationInput,
    actor: FeatureActor = { actorId: "admin", actorRole: "admin" },
  ): FeatureConfiguration {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }
    this.assertCanMutate(def, input.availabilityMode);

    const scopeType: FeatureScopeType = input.scopeType ?? "GLOBAL";
    const scopeId =
      input.scopeId ?? (scopeType === "GLOBAL" ? "global" : "default");
    const existing = this.configurations.get(
      configKey(featureKey, scopeType, scopeId),
    );
    const base =
      existing ?? this.getConfiguration(featureKey, "GLOBAL", "global");

    const now = new Date().toISOString();
    const activeSessions = this.getActiveSessionsCount(featureKey);
    const disablePolicy: DisablePolicy =
      input.disablePolicy ??
      (activeSessions > 0 && input.availabilityMode === "DISABLED"
        ? "graceful"
        : base.disablePolicy);

    const next: FeatureConfiguration = {
      ...base,
      featureKey,
      scopeType,
      scopeId,
      availabilityMode: input.availabilityMode ?? base.availabilityMode,
      lifecycleStatus: input.lifecycleStatus ?? base.lifecycleStatus,
      maintenanceMessage:
        input.maintenanceMessage !== undefined
          ? input.maintenanceMessage
          : base.maintenanceMessage,
      disablePolicy,
      allowedRoles: input.allowedRoles ?? base.allowedRoles,
      allowedUserIds: input.allowedUserIds ?? base.allowedUserIds,
      internalTesters: input.internalTesters ?? base.internalTesters,
      blockedOperations: input.blockedOperations ?? base.blockedOperations,
      rolloutPercentage: input.rolloutPercentage ?? base.rolloutPercentage,
      updatedBy: actor.actorId,
      updatedAt: now,
      version: base.version + 1,
      reason: input.reason ?? null,
    };

    this.configurations.set(configKey(featureKey, scopeType, scopeId), next);
    this.invalidateCache();

    const action = this.mapAvailabilityAction(
      next.availabilityMode,
      existing?.availabilityMode,
    );
    const event = this.recordAuditEvent({
      featureKey,
      scopeType,
      scopeId,
      action,
      actor,
      previousState: existing ? { ...existing } : null,
      newState: { ...next },
      reason: input.reason ?? null,
      activeSessionsAtChange: activeSessions,
      disablePolicy,
    });
    this.persistToDisk();
    this.onConfigurationChanged?.(event);
    return next;
  }

  setWorkspaceOverride(
    workspaceId: string,
    featureKey: string,
    input: WorkspaceFeatureOverrideInput,
    actor: FeatureActor = { actorId: "admin", actorRole: "admin" },
  ): FeatureConfiguration | null {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }
    if (input.availabilityMode === null) {
      const key = configKey(featureKey, "WORKSPACE", workspaceId);
      const existing = this.configurations.get(key) ?? null;
      this.configurations.delete(key);
      this.invalidateCache();
      if (existing) {
        const event = this.recordAuditEvent({
          featureKey,
          scopeType: "WORKSPACE",
          scopeId: workspaceId,
          action: "WORKSPACE_OVERRIDE_REMOVED",
          actor,
          previousState: { ...existing },
          newState: { removed: true },
          reason: input.reason ?? "Workspace override removed",
          activeSessionsAtChange: this.getActiveSessionsCount(featureKey),
        });
        this.persistToDisk();
        this.onConfigurationChanged?.(event);
      }
      return null;
    }

    this.assertCanMutate(def, input.availabilityMode);
    const key = configKey(featureKey, "WORKSPACE", workspaceId);
    const existing = this.configurations.get(key);
    const globalBase = this.getConfiguration(featureKey, "GLOBAL", "global");
    const now = new Date().toISOString();
    const activeSessions = this.getActiveSessionsCount(featureKey);

    const next: FeatureConfiguration = {
      ...globalBase,
      ...(existing ?? {}),
      featureKey,
      scopeType: "WORKSPACE",
      scopeId: workspaceId,
      availabilityMode: input.availabilityMode,
      maintenanceMessage:
        input.maintenanceMessage !== undefined
          ? input.maintenanceMessage
          : (existing?.maintenanceMessage ?? null),
      disablePolicy:
        input.disablePolicy ??
        existing?.disablePolicy ??
        globalBase.disablePolicy,
      allowedRoles: input.allowedRoles ?? existing?.allowedRoles ?? [],
      blockedOperations:
        input.blockedOperations ?? existing?.blockedOperations ?? [],
      updatedBy: actor.actorId,
      updatedAt: now,
      version: (existing?.version ?? 0) + 1,
      reason: input.reason ?? null,
    };

    this.configurations.set(key, next);
    this.invalidateCache();

    const event = this.recordAuditEvent({
      featureKey,
      scopeType: "WORKSPACE",
      scopeId: workspaceId,
      action: "WORKSPACE_OVERRIDE_UPDATED",
      actor,
      previousState: existing ? { ...existing } : null,
      newState: { ...next },
      reason: input.reason ?? null,
      activeSessionsAtChange: activeSessions,
      disablePolicy: next.disablePolicy,
    });
    this.persistToDisk();
    this.onConfigurationChanged?.(event);
    return next;
  }

  setKillSwitch(
    featureKey: string,
    input: KillSwitchInput,
    actor: FeatureActor = { actorId: "admin", actorRole: "admin" },
  ): FeatureConfiguration {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }
    if (def.isSystemCritical && input.active) {
      throw new SystemCriticalFeatureError(featureKey);
    }

    const existing = this.getConfiguration(featureKey, "GLOBAL", "global");
    const now = new Date().toISOString();
    const next: FeatureConfiguration = {
      ...existing,
      killSwitchActive: input.active,
      disablePolicy: input.disablePolicy,
      updatedBy: actor.actorId,
      updatedAt: now,
      version: existing.version + 1,
      reason: input.reason,
    };

    this.configurations.set(configKey(featureKey, "GLOBAL", "global"), next);
    this.invalidateCache();

    const event = this.recordAuditEvent({
      featureKey,
      scopeType: "GLOBAL",
      scopeId: "global",
      action: input.active
        ? "KILL_SWITCH_ACTIVATED"
        : "KILL_SWITCH_DEACTIVATED",
      actor,
      previousState: { ...existing },
      newState: { ...next },
      reason: input.reason,
      activeSessionsAtChange: this.getActiveSessionsCount(featureKey),
      disablePolicy: input.disablePolicy,
    });
    this.persistToDisk();
    this.onConfigurationChanged?.(event);
    return next;
  }

  rollbackFeature(
    featureKey: string,
    input: RollbackFeatureInput = {},
    actor: FeatureActor = { actorId: "admin", actorRole: "admin" },
  ): FeatureConfiguration {
    const def = this.registry.get(featureKey);
    if (!def) {
      throw new FeatureNotFoundError(featureKey);
    }

    const scopeType = input.scopeType ?? "GLOBAL";
    const scopeId =
      input.scopeId ?? (scopeType === "GLOBAL" ? "global" : "default");
    const candidates = this.auditEvents.filter(
      (ev) =>
        ev.featureKey === featureKey &&
        ev.scopeType === scopeType &&
        ev.scopeId === scopeId &&
        ev.previousState !== null,
    );

    const targetEvent = input.auditEventId
      ? candidates.find((ev) => ev.id === input.auditEventId)
      : candidates[candidates.length - 1];

    if (!targetEvent || !targetEvent.previousState) {
      throw new Error(`No rollback snapshot available for '${featureKey}'`);
    }

    const current = this.getConfiguration(featureKey, scopeType, scopeId);
    const restoredRaw =
      targetEvent.previousState as unknown as FeatureConfiguration;
    const now = new Date().toISOString();
    const restored: FeatureConfiguration = {
      ...current,
      ...restoredRaw,
      featureKey,
      scopeType,
      scopeId,
      updatedBy: actor.actorId,
      updatedAt: now,
      version: current.version + 1,
      reason: input.reason ?? `Rollback to state before ${targetEvent.id}`,
    };

    this.configurations.set(
      configKey(featureKey, scopeType, scopeId),
      restored,
    );
    this.invalidateCache();

    const event = this.recordAuditEvent({
      featureKey,
      scopeType,
      scopeId,
      action: "ROLLBACK",
      actor,
      previousState: { ...current },
      newState: { ...restored },
      reason: restored.reason,
      activeSessionsAtChange: this.getActiveSessionsCount(featureKey),
      disablePolicy: restored.disablePolicy,
    });
    this.persistToDisk();
    this.onConfigurationChanged?.(event);
    return restored;
  }

  getHistory(featureKey?: string): FeatureAuditEvent[] {
    const items = featureKey
      ? this.auditEvents.filter((ev) => ev.featureKey === featureKey)
      : this.auditEvents;
    return [...items].reverse();
  }

  private recordAuditEvent(params: {
    featureKey: string;
    scopeType: FeatureScopeType;
    scopeId: string;
    action: FeatureAuditAction;
    actor: FeatureActor;
    previousState: Record<string, unknown> | null;
    newState: Record<string, unknown>;
    reason: string | null;
    activeSessionsAtChange: number;
    disablePolicy?: DisablePolicy;
  }): FeatureAuditEvent {
    const event: FeatureAuditEvent = {
      id: randomUUID(),
      featureKey: params.featureKey,
      scopeType: params.scopeType,
      scopeId: params.scopeId,
      action: params.action,
      actorId: params.actor.actorId,
      actorRole: params.actor.actorRole,
      previousState: params.previousState,
      newState: params.newState,
      reason: params.reason,
      environment: this.environment,
      activeSessionsAtChange: params.activeSessionsAtChange,
      disablePolicy: params.disablePolicy,
      timestamp: new Date().toISOString(),
    };
    this.auditEvents.push(event);
    return event;
  }
}
