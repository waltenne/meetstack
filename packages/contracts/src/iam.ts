import { z } from "zod";

export const UserStatusSchema = z.enum(["active", "disabled", "locked"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const SystemRoleSlugSchema = z.enum([
  "admin",
  "organizer",
  "host",
  "moderator",
  "viewer",
]);
export type SystemRoleSlug = z.infer<typeof SystemRoleSlugSchema>;

export const PasswordResetIssuerSchema = z.enum([
  "self_smtp",
  "admin_reset",
  "cli_recovery",
]);
export type PasswordResetIssuer = z.infer<typeof PasswordResetIssuerSchema>;

export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(32, "Username must be at most 32 characters")
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,31}$/,
    "Username must contain only ASCII letters, numbers, '.', '-', or '_'",
  );

export const PublicUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(160),
  username: z.string().min(3).max(32),
  email: z.string().email(),
  role: SystemRoleSlugSchema,
  status: UserStatusSchema,
  avatarKey: z.string().nullable(),
  mustChangePassword: z.boolean(),
  passwordChangedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastLoginAt: z.string().nullable(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthSessionInfoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  lastSeenAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean().optional(),
});
export type AuthSessionInfo = z.infer<typeof AuthSessionInfoSchema>;

export const PasswordPolicySchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be at most 128 characters");

export const BootstrapInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  username: UsernameSchema.optional(),
  email: z.string().trim().email().max(254),
  password: PasswordPolicySchema,
  bootstrapToken: z.string().trim().min(1).optional(),
});
export type BootstrapInput = z.infer<typeof BootstrapInputSchema>;

export const LoginInputSchema = z
  .object({
    identifier: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    password: z.string().min(1).max(128),
  })
  .superRefine((data, ctx) => {
    const hasId = Boolean(data.identifier && data.identifier.trim().length > 0);
    const hasEmail = Boolean(data.email && data.email.trim().length > 0);
    if (!hasId && !hasEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe usuário ou e-mail.",
        path: ["identifier"],
      });
    }
    if (
      hasId &&
      hasEmail &&
      data.identifier!.trim().toLowerCase() !== data.email!.trim().toLowerCase()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Campos de identificação conflitantes.",
        path: ["identifier"],
      });
    }
  });
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const ChangePasswordInputSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: PasswordPolicySchema,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;

export const UpdateProfileInputSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  avatarKey: z.string().trim().max(512).nullable().optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;

export const AdminCreateUserInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  username: UsernameSchema.optional(),
  email: z.string().trim().email().max(254),
  password: PasswordPolicySchema,
  role: SystemRoleSlugSchema.default("viewer"),
  mustChangePassword: z.boolean().default(true),
});
export type AdminCreateUserInput = z.infer<typeof AdminCreateUserInputSchema>;

export const AdminUpdateUserInputSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  username: UsernameSchema.optional(),
  email: z.string().trim().email().max(254).optional(),
  role: SystemRoleSlugSchema.optional(),
  status: UserStatusSchema.optional(),
  mustChangePassword: z.boolean().optional(),
});
export type AdminUpdateUserInput = z.infer<typeof AdminUpdateUserInputSchema>;

export const AdminResetPasswordInputSchema = z.object({
  newPassword: PasswordPolicySchema.optional(),
  mustChangePassword: z.boolean().default(true),
});
export type AdminResetPasswordInput = z.infer<
  typeof AdminResetPasswordInputSchema
>;

export const ForgotPasswordInputSchema = z.object({
  email: z.string().trim().email().max(254),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: PasswordPolicySchema,
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

// ---------------------------------------------------------------------------
// MeetStack v0.2.x — Fase 1B.3: RBAC & Permissions Contracts
// ---------------------------------------------------------------------------

export const PERMISSION_KEYS = [
  "users.read",
  "users.manage",
  "users.reset_password",
  "roles.read",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "modules.manage",
  "events.read",
  "events.manage",
  "events.operate",
  "presentations.create",
  "presentations.read",
  "presentations.update",
  "presentations.delete",
  "presentations.operate",
  "presentations.moderate",
  "quiz.create",
  "quiz.manage",
  "quiz.operate",
  "wordcloud.manage",
  "wordcloud.moderate",
  "raffle.manage",
  "raffle.operate",
  "racer.manage",
  "racer.operate",
  "crm.manage",
  "results.export",
  "public.participate",
] as const;

export const toolPermissions = {
  presentations: "presentations.read",
  draws: "raffle.manage",
  mascot_racer: "racer.manage",
  quiz: "quiz.manage",
  word_cloud: "wordcloud.manage",
} as const satisfies Record<string, PermissionKey>;

export const PermissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof PermissionKeySchema>;

export const RoleScopeTypeSchema = z.enum(["global", "workspace", "session"]);
export type RoleScopeType = z.infer<typeof RoleScopeTypeSchema>;

export const PermissionDescriptorSchema = z.object({
  id: z.string().uuid(),
  key: PermissionKeySchema,
  module: z.string().min(1).max(80),
  description: z.string().max(300),
  isSystem: z.boolean(),
  createdAt: z.string(),
  dependencies: z.array(PermissionKeySchema).optional(),
  critical: z.boolean().optional(),
  delegable: z.boolean().optional(),
  domain: z.string().max(80).optional(),
});
export type PermissionDescriptor = z.infer<typeof PermissionDescriptorSchema>;

export const RoleRecordSchema = z.object({
  id: z.string().uuid(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/, "Role slug must be lowercase alphanumeric"),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().max(400).nullable(),
  isSystem: z.boolean(),
  scopeType: RoleScopeTypeSchema,
  permissions: z.array(PermissionKeySchema),
  createdAt: z.string(),
  updatedAt: z.string(),
  status: z.enum(["active", "disabled"]).default("active"),
  version: z.number().int().min(1).default(1),
  icon: z.string().max(64).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  assignedUsersCount: z.number().int().min(0).optional(),
});
export type RoleRecord = z.infer<typeof RoleRecordSchema>;

export const CreateCustomRoleInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/, "Role slug must be lowercase alphanumeric"),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  scopeType: RoleScopeTypeSchema.default("global"),
  permissions: z.array(PermissionKeySchema).default([]),
});
export type CreateCustomRoleInput = z.infer<typeof CreateCustomRoleInputSchema>;

export const UpdateCustomRoleInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  scopeType: RoleScopeTypeSchema.optional(),
  status: z.enum(["active", "disabled"]).optional(),
  icon: z.string().max(64).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  expectedVersion: z.number().int().min(1).optional(),
});
export type UpdateCustomRoleInput = z.infer<typeof UpdateCustomRoleInputSchema>;

export const SetRolePermissionsInputSchema = z.object({
  permissions: z.array(PermissionKeySchema),
  expectedVersion: z.number().int().min(1).optional(),
});
export type SetRolePermissionsInput = z.infer<
  typeof SetRolePermissionsInputSchema
>;

export const DuplicateRoleInputSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2).max(64),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
});
export type DuplicateRoleInput = z.infer<typeof DuplicateRoleInputSchema>;

export const AdminUserListQuerySchema = z.object({
  search: z.string().trim().max(160).optional(),
  role: z.string().trim().max(64).optional(),
  status: UserStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminUserListQuery = z.infer<typeof AdminUserListQuerySchema>;

export const AdminUserListResponseSchema = z.object({
  users: z.array(
    PublicUserSchema.extend({
      assignedRoles: z.array(
        RoleRecordSchema.pick({ id: true, slug: true, displayName: true }),
      ),
    }),
  ),
  pagination: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
  summary: z.object({
    total: z.number(),
    active: z.number(),
    disabled: z.number(),
    locked: z.number(),
  }),
});
export type AdminUserListResponse = z.infer<typeof AdminUserListResponseSchema>;

export const AssignUserRoleInputSchema = z.object({
  roleId: z.string().min(1).max(64), // UUID or slug
  workspaceId: z.string().trim().min(1).max(120).default("global"),
});
export type AssignUserRoleInput = z.infer<typeof AssignUserRoleInputSchema>;

export const SetUserRolesInputSchema = z.object({
  roleIds: z.array(z.string().min(1).max(64)).min(1),
  workspaceId: z.string().trim().min(1).max(120).default("global"),
});
export type SetUserRolesInput = z.infer<typeof SetUserRolesInputSchema>;

export const EffectivePermissionsSchema = z.object({
  userId: z.string().uuid(),
  workspaceId: z.string(),
  roles: z.array(
    z.object({
      id: z.string().uuid(),
      slug: z.string(),
      displayName: z.string(),
      isSystem: z.boolean(),
      workspaceId: z.string(),
    }),
  ),
  permissions: z.array(PermissionKeySchema),
});
export type EffectivePermissions = z.infer<typeof EffectivePermissionsSchema>;

export const RouteAccessClassSchema = z.enum([
  "PUBLIC",
  "AUTHENTICATED",
  "PERMISSION_REQUIRED",
  "SESSION_SCOPED",
  "INTERNAL",
]);
export type RouteAccessClass = z.infer<typeof RouteAccessClassSchema>;
