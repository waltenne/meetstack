import { z } from "zod";

export const LifecycleStatusSchema = z.enum([
  "PLANNED",
  "DEVELOPMENT",
  "ALPHA",
  "BETA",
  "STABLE",
  "DEPRECATED",
]);
export type LifecycleStatus = z.infer<typeof LifecycleStatusSchema>;

export const AvailabilityModeSchema = z.enum([
  "DISABLED",
  "INTERNAL",
  "ENABLED",
  "MAINTENANCE",
]);
export type AvailabilityMode = z.infer<typeof AvailabilityModeSchema>;

export const FeatureScopeTypeSchema = z.enum([
  "GLOBAL",
  "ENVIRONMENT",
  "WORKSPACE",
  "USER",
]);
export type FeatureScopeType = z.infer<typeof FeatureScopeTypeSchema>;

export const DisablePolicySchema = z.enum(["graceful", "immediate"]);
export type DisablePolicy = z.infer<typeof DisablePolicySchema>;

export const FeatureKindSchema = z.enum([
  "module",
  "submodule",
  "feature",
  "operation",
]);
export type FeatureKind = z.infer<typeof FeatureKindSchema>;

export const FeatureEnvironmentSchema = z.enum([
  "development",
  "testing",
  "staging",
  "production",
]);
export type FeatureEnvironment = z.infer<typeof FeatureEnvironmentSchema>;

export const FeatureReasonCodeSchema = z.enum([
  "FEATURE_ENABLED",
  "FEATURE_DISABLED",
  "FEATURE_INTERNAL_ONLY",
  "FEATURE_MAINTENANCE",
  "FEATURE_DEPENDENCY_DISABLED",
  "FEATURE_PARENT_DISABLED",
  "FEATURE_ACCESS_DENIED",
  "FEATURE_KILL_SWITCH_ACTIVE",
  "FEATURE_NOT_FOUND",
  "FEATURE_OPERATION_RESTRICTED",
  "FEATURE_WORKSPACE_DISABLED",
]);
export type FeatureReasonCode = z.infer<typeof FeatureReasonCodeSchema>;

export const FeatureDefinitionSchema = z.object({
  key: z.string().min(1),
  moduleKey: z.string().min(1),
  parentKey: z.string().min(1).nullable().default(null),
  name: z.string().min(1),
  description: z.string().default(""),
  kind: FeatureKindSchema.default("module"),
  category: z.string().default("core"),
  lifecycleStatus: LifecycleStatusSchema.default("STABLE"),
  defaultAvailability: AvailabilityModeSchema.default("ENABLED"),
  dependencies: z.array(z.string()).default([]),
  isSystemCritical: z.boolean().default(false),
  routePrefixes: z.array(z.string()).default([]),
  apiPrefixes: z.array(z.string()).default([]),
  wsNamespaces: z.array(z.string()).default([]),
  defaultPermissions: z.array(z.string()).default([]),
  operations: z.array(z.string()).default([]),
  version: z.string().default("1.0.0"),
});
export type FeatureDefinition = z.infer<typeof FeatureDefinitionSchema>;

export const FeatureConfigurationSchema = z.object({
  featureKey: z.string().min(1),
  scopeType: FeatureScopeTypeSchema.default("GLOBAL"),
  scopeId: z.string().min(1).default("global"),
  availabilityMode: AvailabilityModeSchema,
  lifecycleStatus: LifecycleStatusSchema.optional(),
  maintenanceMessage: z.string().nullable().default(null),
  killSwitchActive: z.boolean().default(false),
  disablePolicy: DisablePolicySchema.default("graceful"),
  allowedRoles: z.array(z.string()).default([]),
  allowedUserIds: z.array(z.string()).default([]),
  internalTesters: z.array(z.string()).default([]),
  blockedOperations: z.array(z.string()).default([]),
  rolloutPercentage: z.number().int().min(0).max(100).default(100),
  updatedBy: z.string().default("system"),
  updatedAt: z.string(),
  version: z.number().int().min(1).default(1),
  reason: z.string().nullable().default(null),
});
export type FeatureConfiguration = z.infer<typeof FeatureConfigurationSchema>;

export const FeatureDecisionSchema = z.object({
  featureKey: z.string(),
  allowed: z.boolean(),
  visibleInNavigation: z.boolean(),
  reasonCode: FeatureReasonCodeSchema,
  availabilityMode: AvailabilityModeSchema,
  lifecycleStatus: LifecycleStatusSchema,
  effectiveScope: FeatureScopeTypeSchema,
  maintenanceMessage: z.string().nullable().default(null),
  blockedByKey: z.string().nullable().default(null),
  killSwitchActive: z.boolean().default(false),
  isSystemCritical: z.boolean().default(false),
  disablePolicy: DisablePolicySchema.default("graceful"),
  gracefulActiveSessions: z.boolean().default(false),
});
export type FeatureDecision = z.infer<typeof FeatureDecisionSchema>;

export const FeatureAuditActionSchema = z.enum([
  "CREATED",
  "UPDATED",
  "ENABLED",
  "DISABLED",
  "INTERNAL_ONLY",
  "MAINTENANCE",
  "KILL_SWITCH_ACTIVATED",
  "KILL_SWITCH_DEACTIVATED",
  "WORKSPACE_OVERRIDE_UPDATED",
  "WORKSPACE_OVERRIDE_REMOVED",
  "ROLLBACK",
]);
export type FeatureAuditAction = z.infer<typeof FeatureAuditActionSchema>;

export const FeatureAuditEventSchema = z.object({
  id: z.string().min(1),
  featureKey: z.string().min(1),
  scopeType: FeatureScopeTypeSchema,
  scopeId: z.string().min(1),
  action: FeatureAuditActionSchema,
  actorId: z.string().min(1),
  actorRole: z.string().min(1).default("admin"),
  previousState: z.record(z.string(), z.unknown()).nullable().default(null),
  newState: z.record(z.string(), z.unknown()),
  reason: z.string().nullable().default(null),
  environment: z.string().default("development"),
  activeSessionsAtChange: z.number().int().min(0).default(0),
  disablePolicy: DisablePolicySchema.optional(),
  timestamp: z.string(),
});
export type FeatureAuditEvent = z.infer<typeof FeatureAuditEventSchema>;

export const FeatureImpactSchema = z.object({
  featureKey: z.string(),
  directDependents: z.array(z.string()),
  transitiveDependents: z.array(z.string()),
  affectedRoutes: z.array(z.string()),
  affectedApiPrefixes: z.array(z.string()),
  affectedWsNamespaces: z.array(z.string()),
  activeSessionsCount: z.number().int().min(0),
  workspaceOverridesCount: z.number().int().min(0),
  isSystemCritical: z.boolean(),
  recommendedDisablePolicy: DisablePolicySchema,
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
});
export type FeatureImpact = z.infer<typeof FeatureImpactSchema>;

export const UserCapabilitiesSchema = z.object({
  workspaceId: z.string(),
  environment: z.string(),
  role: z.string(),
  isInternalTester: z.boolean(),
  version: z.number().int().min(1),
  generatedAt: z.string(),
  features: z.record(z.string(), FeatureDecisionSchema),
});
export type UserCapabilities = z.infer<typeof UserCapabilitiesSchema>;

export const UpdateFeatureConfigurationInputSchema = z.object({
  availabilityMode: AvailabilityModeSchema.optional(),
  lifecycleStatus: LifecycleStatusSchema.optional(),
  maintenanceMessage: z.string().nullable().optional(),
  disablePolicy: DisablePolicySchema.optional(),
  allowedRoles: z.array(z.string()).optional(),
  allowedUserIds: z.array(z.string()).optional(),
  internalTesters: z.array(z.string()).optional(),
  blockedOperations: z.array(z.string()).optional(),
  rolloutPercentage: z.number().int().min(0).max(100).optional(),
  reason: z.string().max(500).nullable().optional(),
  scopeType: FeatureScopeTypeSchema.optional(),
  scopeId: z.string().min(1).optional(),
});
export type UpdateFeatureConfigurationInput = z.infer<
  typeof UpdateFeatureConfigurationInputSchema
>;

export const WorkspaceFeatureOverrideInputSchema = z.object({
  availabilityMode: AvailabilityModeSchema.nullable(),
  maintenanceMessage: z.string().nullable().optional(),
  disablePolicy: DisablePolicySchema.optional(),
  allowedRoles: z.array(z.string()).optional(),
  blockedOperations: z.array(z.string()).optional(),
  reason: z.string().max(500).nullable().optional(),
});
export type WorkspaceFeatureOverrideInput = z.infer<
  typeof WorkspaceFeatureOverrideInputSchema
>;

export const KillSwitchInputSchema = z.object({
  active: z.boolean(),
  disablePolicy: DisablePolicySchema.default("immediate"),
  reason: z.string().min(3).max(500),
});
export type KillSwitchInput = z.infer<typeof KillSwitchInputSchema>;

export const RollbackFeatureInputSchema = z.object({
  auditEventId: z.string().min(1).optional(),
  reason: z.string().max(500).optional(),
  scopeType: FeatureScopeTypeSchema.optional(),
  scopeId: z.string().min(1).optional(),
});
export type RollbackFeatureInput = z.infer<typeof RollbackFeatureInputSchema>;

export const AdminFeatureSummarySchema = z.object({
  definition: FeatureDefinitionSchema,
  configuration: FeatureConfigurationSchema,
  effectiveDecision: FeatureDecisionSchema,
  workspaceOverrides: z.array(FeatureConfigurationSchema),
  activeSessionsCount: z.number().int().min(0),
});
export type AdminFeatureSummary = z.infer<typeof AdminFeatureSummarySchema>;
