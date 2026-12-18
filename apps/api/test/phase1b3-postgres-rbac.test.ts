import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  ALL_PERMISSION_KEYS,
  AuthorizationService,
  createDatabase,
  IdentityService,
  LastAdminProtectionError,
  PostgresIdentityRepository,
  PostgresRbacRepository,
  RbacService,
} from "@meetstack/core/server";

const TEST_DB_URL = process.env.MEETSTACK_TEST_DATABASE_URL?.trim();

async function applySqlFile(
  db: ReturnType<typeof createDatabase>,
  path: string,
) {
  const content = readFileSync(path, "utf8");
  for (const statement of content.split("--> statement-breakpoint")) {
    const trimmed = statement.trim();
    if (trimmed) await db.db.execute(sql.raw(trimmed));
  }
}

describe.skipIf(!TEST_DB_URL)(
  "Phase 1B.3 — Real PostgreSQL 16 RBAC, Upgrade v0.1.2→0010 & Concurrent Last-Admin",
  () => {
    it("upgrades an existing v0.1.2 database (0000–0008) through 0009–0012, preserves data, and protects last admin under concurrency", async () => {
      // The test drops and rebuilds whole schemas, so it runs in a scratch
      // database: the shared test database is used by other test files at
      // the same time.
      const server = createDatabase({ connectionString: TEST_DB_URL!, max: 1 });
      const scratch = `meetstack_upgrade_${randomBytes(6).toString("hex")}`;
      await server.pool.query(`CREATE DATABASE ${scratch}`);
      const scratchUrl = new URL(TEST_DB_URL!);
      scratchUrl.pathname = `/${scratch}`;
      const db = createDatabase({ connectionString: scratchUrl.toString() });
      const drizzleDir = resolve(process.cwd(), "../../packages/core/drizzle");

      try {
        // 1. Reset schema completely and simulate an existing v0.1.2 database (migrations 0000..0008)
        await db.db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
        await db.db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
        await db.db.execute(sql`CREATE SCHEMA public`);

        const v012Files = [
          "0000_bitter_mantis.sql",
          "0001_tidy_thunderball.sql",
          "0002_omniscient_crystal.sql",
          "0003_useful_rumiko_fujikawa.sql",
          "0004_conscious_black_cat.sql",
          "0005_live_quiz_v2.sql",
          "0006_word_cloud.sql",
          "0007_module_management.sql",
          "0008_module_settings.sql",
        ];
        for (const file of [...v012Files, "0009_iam_identity.sql"])
          await applySqlFile(db, resolve(drizzleDir, file));

        // Seed a pre-existing admin and viewer the way a 0009 database stores
        // them (no username, no RBAC tables yet), then upgrade on top of them.
        const seeded = await db.pool.query<{ id: string; role: string }>(
          `INSERT INTO "users" ("name", "email", "email_normalized", "password_hash", "role")
           VALUES
             ('Upgrade Admin', 'upgrade-admin@meetstack.test', 'upgrade-admin@meetstack.test', 'pre-upgrade-hash', 'admin'),
             ('Pre-existing Viewer', 'pre-viewer@meetstack.test', 'pre-viewer@meetstack.test', 'pre-upgrade-hash', 'viewer')
           RETURNING "id", "role"`,
        );
        const idOf = (role: string) =>
          seeded.rows.find((row) => row.role === role)!.id;
        const boot = { user: { id: idOf("admin") } };
        const viewerUser = { id: idOf("viewer") };

        for (const file of [
          "0010_rbac_permissions.sql",
          "0011_rbac_role_status_version.sql",
          "0012_iam_username_and_password_changed.sql",
        ])
          await applySqlFile(db, resolve(drizzleDir, file));

        const identityRepo = new PostgresIdentityRepository(db.db);
        const identityService = new IdentityService(identityRepo);

        // 0012 backfills usernames from the e-mail local part.
        expect((await identityRepo.findUserById(viewerUser.id))?.username).toBe(
          "pre-viewer",
        );

        const rbacRepo = new PostgresRbacRepository(db.db);
        const authz = new AuthorizationService(rbacRepo);
        const rbacService = new RbacService(rbacRepo, identityRepo, authz);

        // Verify 5 system roles and every catalog permission seeded idempotently
        const roles = await rbacService.listRoles();
        expect(roles.map((r) => r.slug)).toEqual(
          expect.arrayContaining([
            "admin",
            "organizer",
            "host",
            "moderator",
            "viewer",
          ]),
        );
        const perms = await rbacService.listPermissions();
        expect(perms).toHaveLength(ALL_PERMISSION_KEYS.length);

        // Verify safe backfill: pre-existing viewer did NOT receive admin privileges
        const viewerEff = await rbacService.getUserEffectivePermissions(
          viewerUser.id,
        );
        expect(viewerEff.roles.map((r) => r.slug)).toEqual(["viewer"]);
        expect(viewerEff.permissions).not.toContain("users.manage");
        expect(viewerEff.permissions).not.toContain("roles.manage");

        // Verify pre-existing admin preserved admin privileges
        const adminEff = await rbacService.getUserEffectivePermissions(
          boot.user.id,
        );
        expect(adminEff.roles.map((r) => r.slug)).toEqual(["admin"]);
        expect(adminEff.permissions).toHaveLength(ALL_PERMISSION_KEYS.length);

        // 2. Concurrent Last-Admin Protection under real PostgreSQL transactions!
        // Create a second admin, then concurrently attempt to disable/demote BOTH admins simultaneously.
        // Exactly ONE may succeed and the second MUST fail with LastAdminProtectionError.
        const secondAdmin = await identityService.adminCreateUser(
          { userId: boot.user.id, role: "admin" },
          {
            name: "Second Admin",
            email: "second-admin@meetstack.test",
            password: "SecondAdmin#2026!",
            role: "admin",
            mustChangePassword: false,
          },
          {},
        );
        await rbacRepo.syncUserPrimaryRole(secondAdmin.id, "admin");

        const results = await Promise.allSettled([
          identityRepo.updateUser(boot.user.id, { status: "disabled" }),
          identityRepo.updateUser(secondAdmin.id, { status: "disabled" }),
        ]);

        const fulfilled = results.filter((r) => r.status === "fulfilled");
        const rejected = results.filter((r) => r.status === "rejected");
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
          LastAdminProtectionError,
        );

        // Confirm exactly 1 active admin remains in PostgreSQL
        const remainingActiveAdmins = await identityRepo.countActiveAdmins();
        expect(remainingActiveAdmins).toBe(1);

        // 3. Also verify clean from-zero drizzle migrate() with 0000..0010 in _journal.json
        await db.db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
        await db.db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
        await db.db.execute(sql`CREATE SCHEMA public`);
        await migrate(db.db, { migrationsFolder: drizzleDir });

        const freshRoles = await rbacRepo.listRoles();
        expect(freshRoles).toHaveLength(5);
      } finally {
        await db.close();
        await server.pool.query(
          `DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`,
        );
        await server.close();
      }
    }, 120_000);
  },
);
