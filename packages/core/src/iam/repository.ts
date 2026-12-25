import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type {
  PasswordResetIssuer,
  SystemRoleSlug,
  UserStatus,
} from "@meetstack/contracts";
import type { Database } from "../db/client.js";
import {
  authSessions,
  iamAuditLogs,
  passwordResetTokens,
  systemBootstrap,
  users,
} from "../db/schema.js";
import {
  BootstrapAlreadyCompletedError,
  EmailAlreadyExistsError,
  InvalidResetTokenError,
  LastAdminProtectionError,
  UsernameAlreadyExistsError,
} from "./errors.js";
import { LAST_ADMIN_ADVISORY_LOCK_KEY } from "./rbac-catalog.js";

export interface UserRecord {
  id: string;
  name: string;
  username: string;
  usernameNormalized: string;
  email: string;
  emailNormalized: string;
  passwordHash: string;
  role: SystemRoleSlug;
  avatarKey: string | null;
  status: UserStatus;
  mustChangePassword: boolean;
  passwordChangedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  csrfSecret: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: string | null;
}

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  issuedBy: PasswordResetIssuer;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface IamAuditLogInput {
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  workspaceId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

export interface IamAuditLogRecord extends IamAuditLogInput {
  id: string;
  createdAt: Date;
}

export interface BootstrapStateRecord {
  completed: boolean;
  completedAt: Date | null;
  initialAdminUserId: string | null;
}

export interface IdentityRepository {
  getBootstrapState(): Promise<BootstrapStateRecord>;
  completeBootstrapAtomic(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
  }): Promise<UserRecord>;

  createUser(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
    role: SystemRoleSlug;
    status?: UserStatus;
    mustChangePassword?: boolean;
  }): Promise<UserRecord>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUserByEmailNormalized(
    emailNormalized: string,
  ): Promise<UserRecord | null>;
  findUserByUsernameNormalized(
    usernameNormalized: string,
  ): Promise<UserRecord | null>;
  findUserByIdentifier(identifier: string): Promise<UserRecord | null>;
  listUsers(): Promise<UserRecord[]>;
  countActiveAdmins(): Promise<number>;
  updateUser(
    id: string,
    patch: Partial<{
      name: string;
      username: string;
      usernameNormalized: string;
      email: string;
      emailNormalized: string;
      passwordHash: string;
      role: SystemRoleSlug;
      avatarKey: string | null;
      status: UserStatus;
      mustChangePassword: boolean;
      passwordChangedAt: Date | null;
      lastLoginAt: Date | null;
    }>,
  ): Promise<UserRecord | null>;

  createSession(input: {
    userId: string;
    tokenHash: string;
    csrfSecret: string;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }): Promise<AuthSessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<AuthSessionRecord | null>;
  touchSession(id: string, lastSeenAt: Date, expiresAt: Date): Promise<void>;
  listActiveSessionsForUser(
    userId: string,
    now: Date,
  ): Promise<AuthSessionRecord[]>;
  revokeSession(id: string, reason: string, revokedAt: Date): Promise<boolean>;
  revokeAllSessionsForUser(
    userId: string,
    reason: string,
    revokedAt: Date,
    exceptSessionId?: string,
  ): Promise<number>;

  createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    issuedBy: PasswordResetIssuer;
    expiresAt: Date;
  }): Promise<PasswordResetTokenRecord>;
  consumePasswordResetTokenAtomic(input: {
    tokenHash: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<{ userId: string; tokenId: string }>;

  appendAuditLog(entry: IamAuditLogInput): Promise<IamAuditLogRecord>;
  listAuditLogs(limit?: number): Promise<IamAuditLogRecord[]>;
}

function mapUser(row: typeof users.$inferSelect): UserRecord {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    usernameNormalized: row.usernameNormalized,
    email: row.email,
    emailNormalized: row.emailNormalized,
    passwordHash: row.passwordHash,
    role: row.role as SystemRoleSlug,
    avatarKey: row.avatarKey,
    status: row.status as UserStatus,
    mustChangePassword: row.mustChangePassword,
    passwordChangedAt: row.passwordChangedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastLoginAt: row.lastLoginAt,
  };
}

function mapSession(row: typeof authSessions.$inferSelect): AuthSessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    tokenHash: row.tokenHash,
    csrfSecret: row.csrfSecret,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    revokedReason: row.revokedReason,
  };
}

export class PostgresIdentityRepository implements IdentityRepository {
  constructor(private readonly db: Database) {}

  async getBootstrapState(): Promise<BootstrapStateRecord> {
    const rows = await this.db
      .select()
      .from(systemBootstrap)
      .where(eq(systemBootstrap.id, 1))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return { completed: false, completedAt: null, initialAdminUserId: null };
    }
    return {
      completed: true,
      completedAt: row.completedAt,
      initialAdminUserId: row.initialAdminUserId,
    };
  }

  async completeBootstrapAtomic(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(systemBootstrap)
        .where(eq(systemBootstrap.id, 1))
        .limit(1);
      if (existing.length > 0) {
        throw new BootstrapAlreadyCompletedError();
      }

      const [created] = await tx
        .insert(users)
        .values({
          name: input.name,
          username: input.username,
          usernameNormalized: input.usernameNormalized,
          email: input.email,
          emailNormalized: input.emailNormalized,
          passwordHash: input.passwordHash,
          role: "admin",
          status: "active",
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        })
        .returning();
      if (!created) {
        throw new Error("Failed to create initial administrator");
      }

      const inserted = await tx
        .insert(systemBootstrap)
        .values({
          id: 1,
          initialAdminUserId: created.id,
        })
        .onConflictDoNothing({ target: systemBootstrap.id })
        .returning();

      if (inserted.length === 0) {
        throw new BootstrapAlreadyCompletedError();
      }

      return mapUser(created);
    });
  }

  async createUser(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
    role: SystemRoleSlug;
    status?: UserStatus;
    mustChangePassword?: boolean;
  }): Promise<UserRecord> {
    try {
      const [created] = await this.db
        .insert(users)
        .values({
          name: input.name,
          username: input.username,
          usernameNormalized: input.usernameNormalized,
          email: input.email,
          emailNormalized: input.emailNormalized,
          passwordHash: input.passwordHash,
          role: input.role,
          status: input.status ?? "active",
          mustChangePassword: input.mustChangePassword ?? false,
          passwordChangedAt: new Date(),
        })
        .returning();
      if (!created) throw new Error("Failed to insert user");
      return mapUser(created);
    } catch (err: unknown) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      const constraint =
        (err as { constraint?: string; cause?: { constraint?: string } })
          ?.constraint ??
        (err as { cause?: { constraint?: string } })?.cause?.constraint ??
        "";
      if (pgCode === "23505") {
        if (constraint.includes("username")) {
          throw new UsernameAlreadyExistsError();
        }
        throw new EmailAlreadyExistsError();
      }
      throw err;
    }
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findUserByEmailNormalized(
    emailNormalized: string,
  ): Promise<UserRecord | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.emailNormalized, emailNormalized))
      .limit(1);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findUserByUsernameNormalized(
    usernameNormalized: string,
  ): Promise<UserRecord | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.usernameNormalized, usernameNormalized))
      .limit(1);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findUserByIdentifier(identifier: string): Promise<UserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    if (!norm) return null;
    if (norm.includes("@")) {
      return this.findUserByEmailNormalized(norm);
    }
    return this.findUserByUsernameNormalized(norm);
  }

  async listUsers(): Promise<UserRecord[]> {
    const rows = await this.db
      .select()
      .from(users)
      .orderBy(desc(users.createdAt));
    return rows.map(mapUser);
  }

  async countActiveAdmins(): Promise<number> {
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.status, "active")));
    return rows.length;
  }

  async updateUser(
    id: string,
    patch: Partial<{
      name: string;
      username: string;
      usernameNormalized: string;
      email: string;
      emailNormalized: string;
      passwordHash: string;
      role: SystemRoleSlug;
      avatarKey: string | null;
      status: UserStatus;
      mustChangePassword: boolean;
      passwordChangedAt: Date | null;
      lastLoginAt: Date | null;
    }>,
  ): Promise<UserRecord | null> {
    const mayAffectAdminPool =
      (patch.role !== undefined && patch.role !== "admin") ||
      (patch.status !== undefined && patch.status !== "active");

    try {
      if (mayAffectAdminPool) {
        return await this.db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(${LAST_ADMIN_ADVISORY_LOCK_KEY})`,
          );
          const [existing] = await tx
            .select()
            .from(users)
            .where(eq(users.id, id))
            .limit(1);
          if (!existing) return null;

          if (existing.role === "admin" && existing.status === "active") {
            const activeAdmins = await tx
              .select({ id: users.id })
              .from(users)
              .where(and(eq(users.role, "admin"), eq(users.status, "active")));
            const otherAdmins = activeAdmins.filter((a) => a.id !== id);
            if (otherAdmins.length === 0) {
              throw new LastAdminProtectionError();
            }
          }

          const [updated] = await tx
            .update(users)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(users.id, id))
            .returning();
          return updated ? mapUser(updated) : null;
        });
      }

      const [updated] = await this.db
        .update(users)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();
      return updated ? mapUser(updated) : null;
    } catch (err: unknown) {
      if (err instanceof LastAdminProtectionError) {
        throw err;
      }
      const pgErr = err as {
        code?: string;
        constraint?: string;
        cause?: { code?: string; constraint?: string };
      };
      const pgCode = pgErr?.code ?? pgErr?.cause?.code;
      const pgConstraint = pgErr?.constraint ?? pgErr?.cause?.constraint ?? "";
      if (pgCode === "23505") {
        if (pgConstraint.includes("username")) {
          throw new UsernameAlreadyExistsError();
        }
        throw new EmailAlreadyExistsError();
      }
      throw err;
    }
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfSecret: string;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }): Promise<AuthSessionRecord> {
    const [created] = await this.db
      .insert(authSessions)
      .values({
        userId: input.userId,
        tokenHash: input.tokenHash,
        csrfSecret: input.csrfSecret,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt: input.expiresAt,
      })
      .returning();
    if (!created) throw new Error("Failed to create session");
    return mapSession(created);
  }

  async findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AuthSessionRecord | null> {
    const rows = await this.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ? mapSession(rows[0]) : null;
  }

  async touchSession(
    id: string,
    lastSeenAt: Date,
    expiresAt: Date,
  ): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ lastSeenAt, expiresAt })
      .where(eq(authSessions.id, id));
  }

  async listActiveSessionsForUser(
    userId: string,
    now: Date,
  ): Promise<AuthSessionRecord[]> {
    const rows = await this.db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      )
      .orderBy(desc(authSessions.lastSeenAt));
    return rows.map(mapSession);
  }

  async revokeSession(
    id: string,
    reason: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const rows = await this.db
      .update(authSessions)
      .set({ revokedAt, revokedReason: reason })
      .where(and(eq(authSessions.id, id), isNull(authSessions.revokedAt)))
      .returning({ id: authSessions.id });
    return rows.length > 0;
  }

  async revokeAllSessionsForUser(
    userId: string,
    reason: string,
    revokedAt: Date,
    exceptSessionId?: string,
  ): Promise<number> {
    const active = await this.db
      .select({ id: authSessions.id })
      .from(authSessions)
      .where(
        and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)),
      );
    let count = 0;
    for (const s of active) {
      if (exceptSessionId && s.id === exceptSessionId) continue;
      const ok = await this.revokeSession(s.id, reason, revokedAt);
      if (ok) count += 1;
    }
    return count;
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    issuedBy: PasswordResetIssuer;
    expiresAt: Date;
  }): Promise<PasswordResetTokenRecord> {
    return this.db.transaction(async (tx) => {
      // Invalidate any previously open reset tokens for this user
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(passwordResetTokens.userId, input.userId),
            isNull(passwordResetTokens.usedAt),
          ),
        );

      const [created] = await tx
        .insert(passwordResetTokens)
        .values({
          userId: input.userId,
          tokenHash: input.tokenHash,
          issuedBy: input.issuedBy,
          expiresAt: input.expiresAt,
        })
        .returning();
      if (!created) throw new Error("Failed to create password reset token");
      return {
        id: created.id,
        userId: created.userId,
        tokenHash: created.tokenHash,
        issuedBy: created.issuedBy as PasswordResetIssuer,
        expiresAt: created.expiresAt,
        usedAt: created.usedAt,
        createdAt: created.createdAt,
      };
    });
  }

  async consumePasswordResetTokenAtomic(input: {
    tokenHash: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<{ userId: string; tokenId: string }> {
    return this.db.transaction(async (tx) => {
      const [consumed] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: input.now })
        .where(
          and(
            eq(passwordResetTokens.tokenHash, input.tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, input.now),
          ),
        )
        .returning();

      if (!consumed) {
        throw new InvalidResetTokenError();
      }

      await tx
        .update(users)
        .set({
          passwordHash: input.newPasswordHash,
          mustChangePassword: false,
          updatedAt: input.now,
        })
        .where(eq(users.id, consumed.userId));

      await tx
        .update(authSessions)
        .set({
          revokedAt: input.now,
          revokedReason: "password_reset",
        })
        .where(
          and(
            eq(authSessions.userId, consumed.userId),
            isNull(authSessions.revokedAt),
          ),
        );

      return { userId: consumed.userId, tokenId: consumed.id };
    });
  }

  async appendAuditLog(entry: IamAuditLogInput): Promise<IamAuditLogRecord> {
    const [created] = await this.db
      .insert(iamAuditLogs)
      .values({
        actorUserId: entry.actorUserId ?? null,
        actorRole: entry.actorRole,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        workspaceId: entry.workspaceId ?? null,
        ipAddress: entry.ipAddress ?? null,
        metadata: entry.metadata ?? {},
      })
      .returning();
    if (!created) throw new Error("Failed to append IAM audit log");
    return {
      id: created.id,
      actorUserId: created.actorUserId,
      actorRole: created.actorRole,
      action: created.action,
      targetType: created.targetType,
      targetId: created.targetId,
      workspaceId: created.workspaceId,
      ipAddress: created.ipAddress,
      metadata: created.metadata,
      createdAt: created.createdAt,
    };
  }

  async listAuditLogs(limit = 100): Promise<IamAuditLogRecord[]> {
    const rows = await this.db
      .select()
      .from(iamAuditLogs)
      .orderBy(desc(iamAuditLogs.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actorRole: row.actorRole,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      workspaceId: row.workspaceId,
      ipAddress: row.ipAddress,
      metadata: row.metadata,
      createdAt: row.createdAt,
    }));
  }
}

export class InMemoryIdentityRepository implements IdentityRepository {
  private bootstrap: BootstrapStateRecord = {
    completed: false,
    completedAt: null,
    initialAdminUserId: null,
  };
  private readonly usersById = new Map<string, UserRecord>();
  private readonly usersByEmail = new Map<string, string>();
  private readonly usersByUsername = new Map<string, string>();
  private readonly sessionsById = new Map<string, AuthSessionRecord>();
  private readonly sessionsByHash = new Map<string, string>();
  private readonly resetTokensByHash = new Map<
    string,
    PasswordResetTokenRecord
  >();
  private readonly auditLogs: IamAuditLogRecord[] = [];

  async getBootstrapState(): Promise<BootstrapStateRecord> {
    return { ...this.bootstrap };
  }

  async completeBootstrapAtomic(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    if (this.bootstrap.completed) {
      throw new BootstrapAlreadyCompletedError();
    }
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      name: input.name,
      username: input.username,
      usernameNormalized: input.usernameNormalized,
      email: input.email,
      emailNormalized: input.emailNormalized,
      passwordHash: input.passwordHash,
      role: "admin",
      avatarKey: null,
      status: "active",
      mustChangePassword: false,
      passwordChangedAt: now,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    this.bootstrap = {
      completed: true,
      completedAt: now,
      initialAdminUserId: user.id,
    };
    this.usersById.set(user.id, user);
    this.usersByEmail.set(user.emailNormalized, user.id);
    this.usersByUsername.set(user.usernameNormalized, user.id);
    return { ...user };
  }

  async createUser(input: {
    name: string;
    username: string;
    usernameNormalized: string;
    email: string;
    emailNormalized: string;
    passwordHash: string;
    role: SystemRoleSlug;
    status?: UserStatus;
    mustChangePassword?: boolean;
  }): Promise<UserRecord> {
    if (this.usersByEmail.has(input.emailNormalized)) {
      throw new EmailAlreadyExistsError();
    }
    if (this.usersByUsername.has(input.usernameNormalized)) {
      throw new UsernameAlreadyExistsError();
    }
    const now = new Date();
    const user: UserRecord = {
      id: randomUUID(),
      name: input.name,
      username: input.username,
      usernameNormalized: input.usernameNormalized,
      email: input.email,
      emailNormalized: input.emailNormalized,
      passwordHash: input.passwordHash,
      role: input.role,
      avatarKey: null,
      status: input.status ?? "active",
      mustChangePassword: input.mustChangePassword ?? false,
      passwordChangedAt: now,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    this.usersById.set(user.id, user);
    this.usersByEmail.set(user.emailNormalized, user.id);
    this.usersByUsername.set(user.usernameNormalized, user.id);
    return { ...user };
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const u = this.usersById.get(id);
    return u ? { ...u } : null;
  }

  async findUserByEmailNormalized(
    emailNormalized: string,
  ): Promise<UserRecord | null> {
    const id = this.usersByEmail.get(emailNormalized);
    if (!id) return null;
    return this.findUserById(id);
  }

  async findUserByUsernameNormalized(
    usernameNormalized: string,
  ): Promise<UserRecord | null> {
    const id = this.usersByUsername.get(usernameNormalized);
    if (!id) return null;
    return this.findUserById(id);
  }

  async findUserByIdentifier(identifier: string): Promise<UserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    if (!norm) return null;
    if (norm.includes("@")) {
      return this.findUserByEmailNormalized(norm);
    }
    return this.findUserByUsernameNormalized(norm);
  }

  async listUsers(): Promise<UserRecord[]> {
    return [...this.usersById.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((u) => ({ ...u }));
  }

  async countActiveAdmins(): Promise<number> {
    let count = 0;
    for (const u of this.usersById.values()) {
      if (u.role === "admin" && u.status === "active") count += 1;
    }
    return count;
  }

  async updateUser(
    id: string,
    patch: Partial<{
      name: string;
      username: string;
      usernameNormalized: string;
      email: string;
      emailNormalized: string;
      passwordHash: string;
      role: SystemRoleSlug;
      avatarKey: string | null;
      status: UserStatus;
      mustChangePassword: boolean;
      passwordChangedAt: Date | null;
      lastLoginAt: Date | null;
    }>,
  ): Promise<UserRecord | null> {
    const existing = this.usersById.get(id);
    if (!existing) return null;
    if (
      patch.emailNormalized &&
      patch.emailNormalized !== existing.emailNormalized
    ) {
      if (this.usersByEmail.has(patch.emailNormalized)) {
        throw new EmailAlreadyExistsError();
      }
      this.usersByEmail.delete(existing.emailNormalized);
      this.usersByEmail.set(patch.emailNormalized, id);
    }
    if (
      patch.usernameNormalized &&
      patch.usernameNormalized !== existing.usernameNormalized
    ) {
      if (this.usersByUsername.has(patch.usernameNormalized)) {
        throw new UsernameAlreadyExistsError();
      }
      this.usersByUsername.delete(existing.usernameNormalized);
      this.usersByUsername.set(patch.usernameNormalized, id);
    }
    const updated: UserRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date(),
    };
    this.usersById.set(id, updated);
    return { ...updated };
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfSecret: string;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }): Promise<AuthSessionRecord> {
    const now = new Date();
    const record: AuthSessionRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      csrfSecret: input.csrfSecret,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: input.expiresAt,
      revokedAt: null,
      revokedReason: null,
    };
    this.sessionsById.set(record.id, record);
    this.sessionsByHash.set(record.tokenHash, record.id);
    return { ...record };
  }

  async findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AuthSessionRecord | null> {
    const id = this.sessionsByHash.get(tokenHash);
    if (!id) return null;
    const s = this.sessionsById.get(id);
    return s ? { ...s } : null;
  }

  async touchSession(
    id: string,
    lastSeenAt: Date,
    expiresAt: Date,
  ): Promise<void> {
    const s = this.sessionsById.get(id);
    if (s) {
      s.lastSeenAt = lastSeenAt;
      s.expiresAt = expiresAt;
    }
  }

  async listActiveSessionsForUser(
    userId: string,
    now: Date,
  ): Promise<AuthSessionRecord[]> {
    return [...this.sessionsById.values()]
      .filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt > now)
      .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
      .map((s) => ({ ...s }));
  }

  async revokeSession(
    id: string,
    reason: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const s = this.sessionsById.get(id);
    if (!s || s.revokedAt) return false;
    s.revokedAt = revokedAt;
    s.revokedReason = reason;
    return true;
  }

  async revokeAllSessionsForUser(
    userId: string,
    reason: string,
    revokedAt: Date,
    exceptSessionId?: string,
  ): Promise<number> {
    let count = 0;
    for (const s of this.sessionsById.values()) {
      if (s.userId !== userId || s.revokedAt) continue;
      if (exceptSessionId && s.id === exceptSessionId) continue;
      s.revokedAt = revokedAt;
      s.revokedReason = reason;
      count += 1;
    }
    return count;
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    issuedBy: PasswordResetIssuer;
    expiresAt: Date;
  }): Promise<PasswordResetTokenRecord> {
    const now = new Date();
    // Invalidate any previously open reset tokens for this user
    for (const existing of this.resetTokensByHash.values()) {
      if (existing.userId === input.userId && !existing.usedAt) {
        existing.usedAt = now;
      }
    }
    const record: PasswordResetTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      issuedBy: input.issuedBy,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: now,
    };
    this.resetTokensByHash.set(record.tokenHash, record);
    return { ...record };
  }

  async consumePasswordResetTokenAtomic(input: {
    tokenHash: string;
    newPasswordHash: string;
    now: Date;
  }): Promise<{ userId: string; tokenId: string }> {
    const token = this.resetTokensByHash.get(input.tokenHash);
    if (!token || token.usedAt) {
      throw new InvalidResetTokenError();
    }

    if (token.expiresAt < input.now) {
      throw new InvalidResetTokenError();
    }

    token.usedAt = input.now;

    const user = this.usersById.get(token.userId);
    if (!user) {
      throw new InvalidResetTokenError();
    }

    user.passwordHash = input.newPasswordHash;
    user.mustChangePassword = false;
    user.updatedAt = input.now;

    // Invalidate all active sessions for this user
    for (const s of this.sessionsById.values()) {
      if (s.userId === token.userId && !s.revokedAt) {
        s.revokedAt = input.now;
        s.revokedReason = "password_reset";
      }
    }

    return { userId: token.userId, tokenId: token.id };
  }

  async appendAuditLog(entry: IamAuditLogInput): Promise<IamAuditLogRecord> {
    const record: IamAuditLogRecord = {
      ...entry,
      id: randomUUID(),
      metadata: entry.metadata ?? {},
      createdAt: new Date(),
    };
    this.auditLogs.push(record);
    return { ...record };
  }

  async listAuditLogs(limit = 100): Promise<IamAuditLogRecord[]> {
    return [...this.auditLogs]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}
