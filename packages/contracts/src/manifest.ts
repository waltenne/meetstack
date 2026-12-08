import { z } from "zod";

export const ToolCategorySchema = z.enum([
  "presentation",
  "engagement",
  "utility",
  "management",
]);
export type ToolCategory = z.infer<typeof ToolCategorySchema>;

export const ToolStatusSchema = z.enum([
  "available",
  "beta",
  "planned",
  "deprecated",
]);
export type ToolStatus = z.infer<typeof ToolStatusSchema>;

export const ToolRoleSchema = z.enum([
  "host",
  "participant",
  "screen",
  "public",
]);
export type ToolRole = z.infer<typeof ToolRoleSchema>;

export const ToolRouteSchema = z.object({
  path: z.string().min(1, "Route path cannot be empty"),
  label: z.string().min(1, "Route label cannot be empty"),
  icon: z.string().optional(),
  role: ToolRoleSchema.optional(),
  public: z.boolean().optional(),
  description: z.string().optional(),
});
export type ToolRoute = z.infer<typeof ToolRouteSchema>;

export const ToolRuntimeRequirementSchema = z.object({
  backend: z.boolean().default(false),
  realtime: z.boolean().default(false),
  database: z.boolean().optional().default(false),
  cache: z.boolean().optional().default(false),
});
export type ToolRuntimeRequirement = z.infer<
  typeof ToolRuntimeRequirementSchema
>;

export const ToolManifestSchema = z.object({
  id: z
    .string()
    .min(2, "ID must have at least 2 characters")
    .max(50, "ID cannot exceed 50 characters")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "ID must be lowercase alphanumeric and may contain single hyphens (kebab-case)",
    ),
  name: z.string().min(2, "Name must have at least 2 characters").max(100),
  description: z
    .string()
    .min(10, "Description must have at least 10 characters")
    .max(500),
  version: z
    .string()
    .regex(
      /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\da-z-]+(?:\.[\da-z-]+)*)?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i,
      "Version must follow semantic versioning (e.g. 1.0.0)",
    ),
  category: ToolCategorySchema,
  icon: z.string().min(1, "Icon identifier is required"),
  status: ToolStatusSchema.default("available"),
  routes: z
    .array(ToolRouteSchema)
    .min(1, "At least one route must be declared"),
  capabilities: z.array(z.string().min(1)).default([]),
  runtime: ToolRuntimeRequirementSchema,
  permissions: z.array(z.string().min(1)).default([]),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type ToolManifest = z.infer<typeof ToolManifestSchema>;
