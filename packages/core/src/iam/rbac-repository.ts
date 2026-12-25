import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type {
  EffectivePermissions,
  PermissionDescriptor,
  PermissionKey,
  RoleRecord,
  RoleScopeType,
  SystemRoleSlug,
} from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import { isPgUniqueViolation } from "../db/pg-errors.js";
import {
  permissions as permissionsTable,
  rolePermissions as rolePermissionsTable,
  roles as rolesTable,
  userRoles as userRolesTable,
  users as usersTable,
} from "../db/schema.js";
import { IamError, LastAdminProtectionError } from "./errors.js";
import {
  LAST_ADMIN_ADVISORY_LOCK_KEY,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_PRIORITY,
  SYSTEM_ROLE_SEEDS,
} from "./rbac-catalog.js";
import type { UserRecord } from "./repository.js";

export interface RoleUserSummary {
  userId: string;
  name: string;
  email: string;
  status: string;
  workspaceId: string;
  assignedAt: string;
}

export interface CreateRoleRepoInput {
  slug: string;
  displayName: string;
  description: string | null;
  scopeType: RoleScopeType;
  permissions: PermissionKey[];
  grantedBy: string | null;
}

export interface UpdateRoleRepoInput {
  displayName?: string;
  description?: string | null;
  scopeType?: RoleScopeType;
  status?: "active" | "disabled";
  icon?: string | null;
  color?: string | null;
  expectedVersion?: number;
}

export interface RbacRepository {
  ensureSeeded(): Promise<void>;
  listPermissions(): Promise<PermissionDescriptor[]>;
  listRoles(): Promise<RoleRecord[]>;
  findRoleByIdOrSlug(idOrSlug: string): Promise<RoleRecord | null>;
  createCustomRole(input: CreateRoleRepoInput): Promise<RoleRecord>;
  updateCustomRole(
    roleId: string,
    patch: UpdateRoleRepoInput,
  ): Promise<RoleRecord | null>;
  deleteCustomRole(roleId: string): Promise<boolean>;
  setRolePermissions(
    roleId: string,
    permissionKeys: PermissionKey[],
    grantedBy: string | null,
  ): Promise<RoleRecord | null>;
  assignUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void>;
  removeUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
  ): Promise<boolean>;
  setUserRoles(
    userId: string,
    roleIds: string[],
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void>;
  getUserEffectivePermissions(
    userId: string,
    workspaceId?: string,
  ): Promise<EffectivePermissions>;
  listRoleUsers(roleId: string): Promise<RoleUserSummary[]>;
  syncUserPrimaryRole(userId: string, roleSlug: SystemRoleSlug): Promise<void>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function computePrimarySystemRole(roleSlugs: string[]): SystemRoleSlug {
  for (const slug of SYSTEM_ROLE_PRIORITY) {
    if (roleSlugs.includes(slug)) return slug;
  }
  return "viewer";
}

// ============================================================================
// InMemoryRbacRepository
// ============================================================================

interface InMemoryRoleRow {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: RoleScopeType;
  createdAt: Date;
  updatedAt: Date;
  status: "active" | "disabled";
  version: number;
  icon: string | null;
  color: string | null;
}

interface InMemoryUserRoleRow {
  userId: string;
  roleId: string;
  workspaceId: string;
  assignedAt: Date;
  assignedBy: string | null;
}

export class InMemoryRbacRepository implements RbacRepository {
  private readonly permissionsByKey = new Map<
    PermissionKey,
    PermissionDescriptor
  >();
  private readonly rolesById = new Map<string, InMemoryRoleRow>();
  private readonly rolesBySlug = new Map<string, string>();
  private readonly rolePerms = new Map<string, Set<PermissionKey>>();
  private readonly userRolesList: InMemoryUserRoleRow[] = [];
  private seeded = false;

  constructor(
    private readonly userLookup?: {
      findUserById(id: string): Promise<UserRecord | null>;
      listUsers(): Promise<UserRecord[]>;
      updateUser?(
        id: string,
        patch: { role?: SystemRoleSlug },
      ): Promise<UserRecord | null>;
    },
  ) {
    this.seedSync();
  }

  private seedSync(): void {
    if (this.seeded) return;
    const nowIso = new Date().toISOString();
    for (const p of PERMISSION_CATALOG) {
      this.permissionsByKey.set(p.key, {
        id: randomUUID(),
        key: p.key,
        module: p.module,
        description: p.description,
        isSystem: true,
        createdAt: nowIso,
        domain: p.domain ?? p.module,
        dependencies: p.dependencies,
        critical: p.critical ?? false,
        delegable: p.delegable ?? true,
      });
    }
    const now = new Date();
    for (const seed of SYSTEM_ROLE_SEEDS) {
      const id = randomUUID();
      this.rolesById.set(id, {
        id,
        slug: seed.slug,
        displayName: seed.displayName,
        description: seed.description,
        isSystem: true,
        scopeType: seed.scopeType,
        createdAt: now,
        updatedAt: now,
        status: "active",
        version: 1,
        icon: null,
        color: null,
      });
      this.rolesBySlug.set(seed.slug, id);
      this.rolePerms.set(id, new Set(seed.permissions));
    }
    this.seeded = true;
  }

  async ensureSeeded(): Promise<void> {
    this.seedSync();
  }

  private toRoleRecord(row: InMemoryRoleRow): RoleRecord {
    const perms = Array.from(this.rolePerms.get(row.id) ?? []).sort();
    return {
      id: row.id,
      slug: row.slug,
      displayName: row.displayName,
      description: row.description,
      isSystem: row.isSystem,
      scopeType: row.scopeType,
      permissions: perms,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      status: row.status,
      version: row.version,
      icon: row.icon,
      color: row.color,
      assignedUsersCount: this.userRolesList.filter((u) => u.roleId === row.id)
        .length,
    };
  }

  async listPermissions(): Promise<PermissionDescriptor[]> {
    this.seedSync();
    return Array.from(this.permissionsByKey.values()).sort((a, b) =>
      a.key.localeCompare(b.key),
    );
  }

  async listRoles(): Promise<RoleRecord[]> {
    this.seedSync();
    return Array.from(this.rolesById.values())
      .map((r) => this.toRoleRecord(r))
      .sort((a, b) => {
        if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
        return a.slug.localeCompare(b.slug);
      });
  }

  async findRoleByIdOrSlug(idOrSlug: string): Promise<RoleRecord | null> {
    this.seedSync();
    const byId = this.rolesById.get(idOrSlug);
    if (byId) return this.toRoleRecord(byId);
    const id = this.rolesBySlug.get(idOrSlug.trim().toLowerCase());
    if (!id) return null;
    const row = this.rolesById.get(id);
    return row ? this.toRoleRecord(row) : null;
  }

  async createCustomRole(input: CreateRoleRepoInput): Promise<RoleRecord> {
    this.seedSync();
    const slug = input.slug.trim().toLowerCase();
    if (this.rolesBySlug.has(slug)) {
      throw new Error(`ROLE_ALREADY_EXISTS:${slug}`);
    }
    const now = new Date();
    const id = randomUUID();
    const row: InMemoryRoleRow = {
      id,
      slug,
      displayName: input.displayName.trim(),
      description: input.description,
      isSystem: false,
      scopeType: input.scopeType,
      createdAt: now,
      updatedAt: now,
      status: "active",
      version: 1,
      icon: null,
      color: null,
    };
    this.rolesById.set(id, row);
    this.rolesBySlug.set(slug, id);
    this.rolePerms.set(id, new Set(input.permissions));
    return this.toRoleRecord(row);
  }

  async updateCustomRole(
    roleId: string,
    patch: UpdateRoleRepoInput,
  ): Promise<RoleRecord | null> {
    const row = this.rolesById.get(roleId);
    if (!row || row.isSystem) return null;
    if (
      patch.expectedVersion !== undefined &&
      row.version !== patch.expectedVersion
    ) {
      throw new IamError(
        "A role foi alterada por outro administrador.",
        "ROLE_VERSION_CONFLICT",
        409,
      );
    }
    if (patch.displayName !== undefined) {
      row.displayName = patch.displayName.trim();
    }
    if (patch.description !== undefined) {
      row.description = patch.description;
    }
    if (patch.scopeType !== undefined) {
      row.scopeType = patch.scopeType;
    }
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.icon !== undefined) row.icon = patch.icon;
    if (patch.color !== undefined) row.color = patch.color;
    row.version += 1;
    row.updatedAt = new Date();
    return this.toRoleRecord(row);
  }

  async deleteCustomRole(roleId: string): Promise<boolean> {
    const row = this.rolesById.get(roleId);
    if (!row) return false;
    this.rolesById.delete(roleId);
    this.rolesBySlug.delete(row.slug);
    this.rolePerms.delete(roleId);
    for (let i = this.userRolesList.length - 1; i >= 0; i -= 1) {
      if (this.userRolesList[i]?.roleId === roleId) {
        this.userRolesList.splice(i, 1);
      }
    }
    return true;
  }

  async setRolePermissions(
    roleId: string,
    permissionKeys: PermissionKey[],
  ): Promise<RoleRecord | null> {
    const row = this.rolesById.get(roleId);
    if (!row) return null;
    this.rolePerms.set(roleId, new Set(permissionKeys));
    row.updatedAt = new Date();
    return this.toRoleRecord(row);
  }

  private async ensureUserBackfilled(userId: string): Promise<void> {
    if (this.userRolesList.some((ur) => ur.userId === userId)) return;
    if (!this.userLookup) return;
    const user = await this.userLookup.findUserById(userId);
    if (!user) return;
    const roleId = this.rolesBySlug.get(user.role);
    if (roleId) {
      this.userRolesList.push({
        userId,
        roleId,
        workspaceId: "global",
        assignedAt: user.createdAt,
        assignedBy: null,
      });
    }
  }

  private async countActiveAdminsExcluding(
    excludeUserId: string,
  ): Promise<number> {
    const adminRoleId = this.rolesBySlug.get("admin");
    if (!adminRoleId || !this.userLookup) return 0;
    const allUsers = await this.userLookup.listUsers();
    let count = 0;
    for (const u of allUsers) {
      if (u.id === excludeUserId || u.status !== "active") continue;
      await this.ensureUserBackfilled(u.id);
      const hasAdmin = this.userRolesList.some(
        (ur) => ur.userId === u.id && ur.roleId === adminRoleId,
      );
      if (hasAdmin) count += 1;
    }
    return count;
  }

  async assignUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void> {
    this.seedSync();
    await this.ensureUserBackfilled(userId);
    const exists = this.userRolesList.some(
      (ur) =>
        ur.userId === userId &&
        ur.roleId === roleId &&
        ur.workspaceId === workspaceId,
    );
    if (!exists) {
      this.userRolesList.push({
        userId,
        roleId,
        workspaceId,
        assignedAt: new Date(),
        assignedBy,
      });
    }
    await this.syncPrimaryFromAssignments(userId);
  }

  async removeUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
  ): Promise<boolean> {
    this.seedSync();
    await this.ensureUserBackfilled(userId);
    const adminRoleId = this.rolesBySlug.get("admin");
    if (roleId === adminRoleId) {
      const remaining = await this.countActiveAdminsExcluding(userId);
      const stillHasOtherAdminAssignment = this.userRolesList.some(
        (ur) =>
          ur.userId === userId &&
          ur.roleId === adminRoleId &&
          ur.workspaceId !== workspaceId,
      );
      if (remaining === 0 && !stillHasOtherAdminAssignment) {
        throw new LastAdminProtectionError();
      }
    }
    const idx = this.userRolesList.findIndex(
      (ur) =>
        ur.userId === userId &&
        ur.roleId === roleId &&
        ur.workspaceId === workspaceId,
    );
    if (idx === -1) return false;
    this.userRolesList.splice(idx, 1);
    await this.syncPrimaryFromAssignments(userId);
    return true;
  }

  async setUserRoles(
    userId: string,
    roleIds: string[],
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void> {
    this.seedSync();
    await this.ensureUserBackfilled(userId);
    const adminRoleId = this.rolesBySlug.get("admin");
    const hadAdmin =
      adminRoleId !== undefined &&
      this.userRolesList.some(
        (ur) =>
          ur.userId === userId &&
          ur.roleId === adminRoleId &&
          ur.workspaceId === workspaceId,
      );
    const willKeepAdmin =
      adminRoleId !== undefined && roleIds.includes(adminRoleId);
    if (hadAdmin && !willKeepAdmin) {
      const remaining = await this.countActiveAdminsExcluding(userId);
      if (remaining === 0) {
        throw new LastAdminProtectionError();
      }
    }
    for (let i = this.userRolesList.length - 1; i >= 0; i -= 1) {
      const ur = this.userRolesList[i];
      if (ur && ur.userId === userId && ur.workspaceId === workspaceId) {
        this.userRolesList.splice(i, 1);
      }
    }
    const now = new Date();
    for (const rid of new Set(roleIds)) {
      this.userRolesList.push({
        userId,
        roleId: rid,
        workspaceId,
        assignedAt: now,
        assignedBy,
      });
    }
    await this.syncPrimaryFromAssignments(userId);
  }

  private async syncPrimaryFromAssignments(userId: string): Promise<void> {
    if (!this.userLookup?.updateUser) return;
    const slugs = this.userRolesList
      .filter((ur) => ur.userId === userId)
      .map((ur) => this.rolesById.get(ur.roleId)?.slug)
      .filter((s): s is string => Boolean(s));
    const primary = computePrimarySystemRole(slugs);
    await this.userLookup.updateUser(userId, { role: primary });
  }

  async syncUserPrimaryRole(
    userId: string,
    roleSlug: SystemRoleSlug,
  ): Promise<void> {
    this.seedSync();
    const targetRoleId = this.rolesBySlug.get(roleSlug);
    if (!targetRoleId) return;
    // Remove previous system roles in global workspace and set the new one
    for (let i = this.userRolesList.length - 1; i >= 0; i -= 1) {
      const ur = this.userRolesList[i];
      if (!ur || ur.userId !== userId || ur.workspaceId !== "global") continue;
      const role = this.rolesById.get(ur.roleId);
      if (role?.isSystem) {
        this.userRolesList.splice(i, 1);
      }
    }
    this.userRolesList.push({
      userId,
      roleId: targetRoleId,
      workspaceId: "global",
      assignedAt: new Date(),
      assignedBy: null,
    });
  }

  async getUserEffectivePermissions(
    userId: string,
    workspaceId = "global",
  ): Promise<EffectivePermissions> {
    this.seedSync();
    await this.ensureUserBackfilled(userId);
    const matching = this.userRolesList.filter(
      (ur) =>
        ur.userId === userId &&
        (ur.workspaceId === "global" || ur.workspaceId === workspaceId),
    );
    const roleSummaries: EffectivePermissions["roles"] = [];
    const permSet = new Set<PermissionKey>();
    for (const ur of matching) {
      const role = this.rolesById.get(ur.roleId);
      if (!role || role.status === "disabled") continue;
      roleSummaries.push({
        id: role.id,
        slug: role.slug,
        displayName: role.displayName,
        isSystem: role.isSystem,
        workspaceId: ur.workspaceId,
      });
      for (const p of this.rolePerms.get(role.id) ?? []) {
        permSet.add(p);
      }
    }
    return {
      userId,
      workspaceId,
      roles: roleSummaries,
      permissions: Array.from(permSet).sort(),
    };
  }

  async listRoleUsers(roleId: string): Promise<RoleUserSummary[]> {
    this.seedSync();
    if (this.userLookup) {
      const all = await this.userLookup.listUsers();
      for (const u of all) {
        await this.ensureUserBackfilled(u.id);
      }
    }
    const results: RoleUserSummary[] = [];
    for (const ur of this.userRolesList) {
      if (ur.roleId !== roleId) continue;
      const user = this.userLookup
        ? await this.userLookup.findUserById(ur.userId)
        : null;
      if (!user) continue;
      results.push({
        userId: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
        workspaceId: ur.workspaceId,
        assignedAt: ur.assignedAt.toISOString(),
      });
    }
    return results;
  }
}

// ============================================================================
// PostgresRbacRepository
// ============================================================================

export class PostgresRbacRepository implements RbacRepository {
  private seeded = false;
  private seedingPromise: Promise<void> | null = null;

  constructor(private readonly db: Database) {}

  async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    if (this.seedingPromise) return this.seedingPromise;
    this.seedingPromise = this.db
      .transaction(async (tx) => {
        if (SYSTEM_ROLE_SEEDS.length > 0) {
          await tx
            .insert(rolesTable)
            .values(
              SYSTEM_ROLE_SEEDS.map((seed) => ({
                slug: seed.slug,
                displayName: seed.displayName,
                description: seed.description,
                isSystem: true,
                scopeType: seed.scopeType,
              })),
            )
            .onConflictDoNothing({ target: rolesTable.slug });
        }
        if (PERMISSION_CATALOG.length > 0) {
          await tx
            .insert(permissionsTable)
            .values(
              PERMISSION_CATALOG.map((perm) => ({
                key: perm.key,
                module: perm.module,
                description: perm.description,
                isSystem: true,
              })),
            )
            .onConflictDoNothing({ target: permissionsTable.key });
        }
        const roleRows = await tx.select().from(rolesTable);
        const permRows = await tx.select().from(permissionsTable);
        const roleIdBySlug = new Map(roleRows.map((r) => [r.slug, r.id]));
        const permIdByKey = new Map(permRows.map((p) => [p.key, p.id]));

        const rolePermValues: { roleId: string; permissionId: string }[] = [];
        for (const seed of SYSTEM_ROLE_SEEDS) {
          const rId = roleIdBySlug.get(seed.slug);
          if (!rId) continue;
          for (const pKey of seed.permissions) {
            const pId = permIdByKey.get(pKey);
            if (!pId) continue;
            rolePermValues.push({ roleId: rId, permissionId: pId });
          }
        }
        if (rolePermValues.length > 0) {
          await tx
            .insert(rolePermissionsTable)
            .values(rolePermValues)
            .onConflictDoNothing({
              target: [
                rolePermissionsTable.roleId,
                rolePermissionsTable.permissionId,
              ],
            });
        }
      })
      .then(() => {
        this.seeded = true;
      })
      .finally(() => {
        this.seedingPromise = null;
      });
    return this.seedingPromise;
  }

  async listPermissions(): Promise<PermissionDescriptor[]> {
    await this.ensureSeeded();
    const rows = await this.db
      .select()
      .from(permissionsTable)
      .orderBy(asc(permissionsTable.key));
    return rows.map((r) => ({
      id: r.id,
      key: r.key as PermissionKey,
      module: r.module,
      description: r.description,
      isSystem: r.isSystem,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private async hydrateRoles(
    roleRows: (typeof rolesTable.$inferSelect)[],
  ): Promise<RoleRecord[]> {
    if (roleRows.length === 0) return [];
    const roleIds = roleRows.map((r) => r.id);
    const rpRows = await this.db
      .select({
        roleId: rolePermissionsTable.roleId,
        key: permissionsTable.key,
      })
      .from(rolePermissionsTable)
      .innerJoin(
        permissionsTable,
        eq(rolePermissionsTable.permissionId, permissionsTable.id),
      )
      .where(inArray(rolePermissionsTable.roleId, roleIds));

    const permsByRole = new Map<string, PermissionKey[]>();
    for (const rp of rpRows) {
      const list = permsByRole.get(rp.roleId) ?? [];
      list.push(rp.key as PermissionKey);
      permsByRole.set(rp.roleId, list);
    }

    return roleRows.map((r) => ({
      id: r.id,
      slug: r.slug,
      displayName: r.displayName,
      description: r.description,
      isSystem: r.isSystem,
      scopeType: r.scopeType as RoleScopeType,
      permissions: (permsByRole.get(r.id) ?? []).sort(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      status: r.status as "active" | "disabled",
      version: r.version,
      icon: r.icon,
      color: r.color,
    }));
  }

  async listRoles(): Promise<RoleRecord[]> {
    await this.ensureSeeded();
    const rows = await this.db
      .select()
      .from(rolesTable)
      .orderBy(asc(rolesTable.slug));
    const hydrated = await this.hydrateRoles(rows);
    return hydrated.sort((a, b) => {
      if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
      return a.slug.localeCompare(b.slug);
    });
  }

  async findRoleByIdOrSlug(idOrSlug: string): Promise<RoleRecord | null> {
    await this.ensureSeeded();
    const isUuid = UUID_REGEX.test(idOrSlug);
    const rows = await this.db
      .select()
      .from(rolesTable)
      .where(
        isUuid
          ? eq(rolesTable.id, idOrSlug)
          : eq(rolesTable.slug, idOrSlug.trim().toLowerCase()),
      )
      .limit(1);
    if (!rows[0]) return null;
    const hydrated = await this.hydrateRoles(rows);
    return hydrated[0] ?? null;
  }

  async createCustomRole(input: CreateRoleRepoInput): Promise<RoleRecord> {
    await this.ensureSeeded();
    const slug = input.slug.trim().toLowerCase();
    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: rolesTable.id })
        .from(rolesTable)
        .where(eq(rolesTable.slug, slug))
        .limit(1);
      if (existing.length > 0) {
        throw new Error(`ROLE_ALREADY_EXISTS:${slug}`);
      }
      let created: typeof rolesTable.$inferSelect | undefined;
      try {
        [created] = await tx
          .insert(rolesTable)
          .values({
            slug,
            displayName: input.displayName.trim(),
            description: input.description,
            isSystem: false,
            scopeType: input.scopeType,
          })
          .returning();
      } catch (err) {
        if (
          isPgUniqueViolation(err, ["roles_slug_unique", "roles_slug_key"])
        ) {
          throw new Error(`ROLE_ALREADY_EXISTS:${slug}`, { cause: err });
        }
        throw err;
      }
      if (!created) throw new Error("Failed to create role");

      if (input.permissions.length > 0) {
        const permRows = await tx
          .select({ id: permissionsTable.id })
          .from(permissionsTable)
          .where(inArray(permissionsTable.key, input.permissions));
        if (permRows.length > 0) {
          await tx
            .insert(rolePermissionsTable)
            .values(
              permRows.map((p) => ({
                roleId: created.id,
                permissionId: p.id,
                grantedBy: input.grantedBy,
              })),
            )
            .onConflictDoNothing();
        }
      }

      return {
        id: created.id,
        slug: created.slug,
        displayName: created.displayName,
        description: created.description,
        isSystem: created.isSystem,
        scopeType: created.scopeType as RoleScopeType,
        permissions: [...new Set(input.permissions)].sort(),
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        status: created.status as "active" | "disabled",
        version: created.version,
        icon: created.icon,
        color: created.color,
      };
    });
  }

  async updateCustomRole(
    roleId: string,
    patch: UpdateRoleRepoInput,
  ): Promise<RoleRecord | null> {
    await this.ensureSeeded();
    const updateValues: Partial<typeof rolesTable.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.displayName !== undefined) {
      updateValues.displayName = patch.displayName.trim();
    }
    if (patch.description !== undefined) {
      updateValues.description = patch.description;
    }
    if (patch.scopeType !== undefined) {
      updateValues.scopeType = patch.scopeType;
    }
    if (patch.status !== undefined) updateValues.status = patch.status;
    if (patch.icon !== undefined) updateValues.icon = patch.icon;
    if (patch.color !== undefined) updateValues.color = patch.color;
    updateValues.version = sql`${rolesTable.version} + 1` as unknown as number;
    const conditions = [
      eq(rolesTable.id, roleId),
      eq(rolesTable.isSystem, false),
    ];
    if (patch.expectedVersion !== undefined) {
      conditions.push(eq(rolesTable.version, patch.expectedVersion));
    }
    const [updated] = await this.db
      .update(rolesTable)
      .set(updateValues)
      .where(and(...conditions))
      .returning();
    if (!updated) {
      if (patch.expectedVersion !== undefined) {
        const [exists] = await this.db
          .select({ id: rolesTable.id })
          .from(rolesTable)
          .where(and(eq(rolesTable.id, roleId), eq(rolesTable.isSystem, false)))
          .limit(1);
        if (exists) {
          throw new IamError(
            "A role foi alterada por outro administrador.",
            "ROLE_VERSION_CONFLICT",
            409,
          );
        }
      }
      return null;
    }
    const hydrated = await this.hydrateRoles([updated]);
    return hydrated[0] ?? null;
  }

  async deleteCustomRole(roleId: string): Promise<boolean> {
    await this.ensureSeeded();
    const deleted = await this.db
      .delete(rolesTable)
      .where(and(eq(rolesTable.id, roleId), eq(rolesTable.isSystem, false)))
      .returning({ id: rolesTable.id });
    return deleted.length > 0;
  }

  async setRolePermissions(
    roleId: string,
    permissionKeys: PermissionKey[],
    grantedBy: string | null,
  ): Promise<RoleRecord | null> {
    await this.ensureSeeded();
    return this.db.transaction(async (tx) => {
      const [role] = await tx
        .select()
        .from(rolesTable)
        .where(eq(rolesTable.id, roleId))
        .limit(1);
      if (!role) return null;

      await tx
        .delete(rolePermissionsTable)
        .where(eq(rolePermissionsTable.roleId, roleId));

      if (permissionKeys.length > 0) {
        const permRows = await tx
          .select({ id: permissionsTable.id })
          .from(permissionsTable)
          .where(inArray(permissionsTable.key, permissionKeys));
        if (permRows.length > 0) {
          await tx
            .insert(rolePermissionsTable)
            .values(
              permRows.map((p) => ({
                roleId,
                permissionId: p.id,
                grantedBy,
              })),
            )
            .onConflictDoNothing();
        }
      }

      const [updated] = await tx
        .update(rolesTable)
        .set({ updatedAt: new Date() })
        .where(eq(rolesTable.id, roleId))
        .returning();

      return {
        id: (updated ?? role).id,
        slug: (updated ?? role).slug,
        displayName: (updated ?? role).displayName,
        description: (updated ?? role).description,
        isSystem: (updated ?? role).isSystem,
        scopeType: (updated ?? role).scopeType as RoleScopeType,
        permissions: [...new Set(permissionKeys)].sort(),
        createdAt: (updated ?? role).createdAt.toISOString(),
        updatedAt: (updated ?? role).updatedAt.toISOString(),
        status: (updated ?? role).status as "active" | "disabled",
        version: (updated ?? role).version,
        icon: (updated ?? role).icon,
        color: (updated ?? role).color,
      };
    });
  }

  async assignUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void> {
    await this.ensureSeeded();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(userRolesTable)
        .values({
          userId,
          roleId,
          workspaceId,
          assignedBy,
        })
        .onConflictDoNothing({
          target: [
            userRolesTable.userId,
            userRolesTable.roleId,
            userRolesTable.workspaceId,
          ],
        });
      await this.syncPrimaryUserRoleTx(tx, userId);
    });
  }

  async removeUserRole(
    userId: string,
    roleId: string,
    workspaceId: string,
  ): Promise<boolean> {
    await this.ensureSeeded();
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(${LAST_ADMIN_ADVISORY_LOCK_KEY})`,
      );
      const [targetRole] = await tx
        .select({ slug: rolesTable.slug })
        .from(rolesTable)
        .where(eq(rolesTable.id, roleId))
        .limit(1);

      if (targetRole?.slug === "admin") {
        const activeAdmins = await tx
          .select({ userId: userRolesTable.userId })
          .from(userRolesTable)
          .innerJoin(usersTable, eq(userRolesTable.userId, usersTable.id))
          .where(
            and(
              eq(userRolesTable.roleId, roleId),
              eq(usersTable.status, "active"),
            ),
          );
        const otherActiveAdmins = new Set(
          activeAdmins.map((a) => a.userId).filter((uid) => uid !== userId),
        );
        if (otherActiveAdmins.size === 0) {
          throw new LastAdminProtectionError();
        }
      }

      const deleted = await tx
        .delete(userRolesTable)
        .where(
          and(
            eq(userRolesTable.userId, userId),
            eq(userRolesTable.roleId, roleId),
            eq(userRolesTable.workspaceId, workspaceId),
          ),
        )
        .returning({ id: userRolesTable.id });

      if (deleted.length > 0) {
        await this.syncPrimaryUserRoleTx(tx, userId);
      }
      return deleted.length > 0;
    });
  }

  async setUserRoles(
    userId: string,
    roleIds: string[],
    workspaceId: string,
    assignedBy: string | null,
  ): Promise<void> {
    await this.ensureSeeded();
    await this.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(${LAST_ADMIN_ADVISORY_LOCK_KEY})`,
      );
      const [adminRole] = await tx
        .select({ id: rolesTable.id })
        .from(rolesTable)
        .where(eq(rolesTable.slug, "admin"))
        .limit(1);

      if (adminRole && !roleIds.includes(adminRole.id)) {
        const activeAdmins = await tx
          .select({ userId: userRolesTable.userId })
          .from(userRolesTable)
          .innerJoin(usersTable, eq(userRolesTable.userId, usersTable.id))
          .where(
            and(
              eq(userRolesTable.roleId, adminRole.id),
              eq(usersTable.status, "active"),
            ),
          );
        const hadAdmin = activeAdmins.some((a) => a.userId === userId);
        const otherActiveAdmins = new Set(
          activeAdmins.map((a) => a.userId).filter((uid) => uid !== userId),
        );
        if (hadAdmin && otherActiveAdmins.size === 0) {
          throw new LastAdminProtectionError();
        }
      }

      await tx
        .delete(userRolesTable)
        .where(
          and(
            eq(userRolesTable.userId, userId),
            eq(userRolesTable.workspaceId, workspaceId),
          ),
        );

      const uniqueRoleIds = [...new Set(roleIds)];
      if (uniqueRoleIds.length > 0) {
        await tx
          .insert(userRolesTable)
          .values(
            uniqueRoleIds.map((rid) => ({
              userId,
              roleId: rid,
              workspaceId,
              assignedBy,
            })),
          )
          .onConflictDoNothing();
      }
      await this.syncPrimaryUserRoleTx(tx, userId);
    });
  }

  private async syncPrimaryUserRoleTx(
    tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
    userId: string,
  ): Promise<void> {
    const rows = await tx
      .select({ slug: rolesTable.slug })
      .from(userRolesTable)
      .innerJoin(rolesTable, eq(userRolesTable.roleId, rolesTable.id))
      .where(eq(userRolesTable.userId, userId));
    const primary = computePrimarySystemRole(rows.map((r) => r.slug));
    await tx
      .update(usersTable)
      .set({ role: primary, updatedAt: new Date() })
      .where(eq(usersTable.id, userId));
  }

  async syncUserPrimaryRole(
    userId: string,
    roleSlug: SystemRoleSlug,
  ): Promise<void> {
    await this.ensureSeeded();
    await this.db.transaction(async (tx) => {
      const [targetRole] = await tx
        .select({ id: rolesTable.id })
        .from(rolesTable)
        .where(eq(rolesTable.slug, roleSlug))
        .limit(1);
      if (!targetRole) return;

      const systemRoles = await tx
        .select({ id: rolesTable.id })
        .from(rolesTable)
        .where(eq(rolesTable.isSystem, true));
      const systemRoleIds = systemRoles.map((r) => r.id);

      if (systemRoleIds.length > 0) {
        await tx
          .delete(userRolesTable)
          .where(
            and(
              eq(userRolesTable.userId, userId),
              eq(userRolesTable.workspaceId, "global"),
              inArray(userRolesTable.roleId, systemRoleIds),
            ),
          );
      }

      await tx
        .insert(userRolesTable)
        .values({
          userId,
          roleId: targetRole.id,
          workspaceId: "global",
        })
        .onConflictDoNothing();
    });
  }

  async getUserEffectivePermissions(
    userId: string,
    workspaceId = "global",
  ): Promise<EffectivePermissions> {
    await this.ensureSeeded();
    const roleRows = await this.db
      .select({
        id: rolesTable.id,
        slug: rolesTable.slug,
        displayName: rolesTable.displayName,
        isSystem: rolesTable.isSystem,
        workspaceId: userRolesTable.workspaceId,
      })
      .from(userRolesTable)
      .innerJoin(rolesTable, eq(userRolesTable.roleId, rolesTable.id))
      .where(
        and(
          eq(userRolesTable.userId, userId),
          eq(rolesTable.status, "active"),
          inArray(
            userRolesTable.workspaceId,
            workspaceId === "global" ? ["global"] : ["global", workspaceId],
          ),
        ),
      );

    // Safe backfill if user was created before RBAC assignment
    if (roleRows.length === 0) {
      const assigned = await this.db
        .select({ id: userRolesTable.roleId })
        .from(userRolesTable)
        .where(eq(userRolesTable.userId, userId))
        .limit(1);
      if (assigned.length > 0) {
        return { userId, workspaceId, roles: [], permissions: [] };
      }
      const [user] = await this.db
        .select({ role: usersTable.role })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);
      if (user) {
        const safeSlug = (
          ["admin", "organizer", "host", "moderator", "viewer"].includes(
            user.role,
          )
            ? user.role
            : "viewer"
        ) as SystemRoleSlug;
        await this.syncUserPrimaryRole(userId, safeSlug);
        return this.getUserEffectivePermissions(userId, workspaceId);
      }
      return { userId, workspaceId, roles: [], permissions: [] };
    }

    const roleIds = roleRows.map((r) => r.id);
    const permRows = await this.db
      .select({ key: permissionsTable.key })
      .from(rolePermissionsTable)
      .innerJoin(
        permissionsTable,
        eq(rolePermissionsTable.permissionId, permissionsTable.id),
      )
      .where(inArray(rolePermissionsTable.roleId, roleIds));

    const perms = Array.from(
      new Set(permRows.map((p) => p.key as PermissionKey)),
    ).sort();

    return {
      userId,
      workspaceId,
      roles: roleRows,
      permissions: perms,
    };
  }

  async listRoleUsers(roleId: string): Promise<RoleUserSummary[]> {
    await this.ensureSeeded();
    const rows = await this.db
      .select({
        userId: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        status: usersTable.status,
        workspaceId: userRolesTable.workspaceId,
        assignedAt: userRolesTable.assignedAt,
      })
      .from(userRolesTable)
      .innerJoin(usersTable, eq(userRolesTable.userId, usersTable.id))
      .where(eq(userRolesTable.roleId, roleId))
      .orderBy(asc(usersTable.email));

    return rows.map((r) => ({
      userId: r.userId,
      name: r.name,
      email: r.email,
      status: r.status,
      workspaceId: r.workspaceId,
      assignedAt: r.assignedAt.toISOString(),
    }));
  }
}
