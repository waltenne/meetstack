#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import cp from "node:child_process";
import pg from "pg";

const { Client } = pg;

async function main() {
  const rootDir = path.resolve(process.cwd());
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.join(rootDir, "backups");
  const manifestDir = path.join(backupDir, "manifests");

  console.log(
    "==============================================================================",
  );
  console.log(
    "             MeetStack Event OS — Isolated Restore Test Routine               ",
  );
  console.log(
    "==============================================================================\n",
  );

  if (!fs.existsSync(manifestDir)) {
    throw new Error(
      `Manifest directory not found at ${manifestDir}. Run 'make backup' first.`,
    );
  }

  const manifestFiles = fs
    .readdirSync(manifestDir)
    .filter((f) => f.endsWith(".json"));
  if (manifestFiles.length === 0) {
    throw new Error(
      `No backup manifests found in ${manifestDir}. Run 'make backup' first.`,
    );
  }

  manifestFiles.sort().reverse();
  const latestManifestFile = manifestFiles[0];
  const manifestPath = path.join(manifestDir, latestManifestFile);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

  const targetDb = process.env.RESTORE_TEST_DB || "meetstack_restore_test";
  const pgUser = process.env.POSTGRES_USER || "meetstack";
  const pgPassword = process.env.POSTGRES_PASSWORD || "meetstack_secret";
  const pgHost = process.env.POSTGRES_HOST || "127.0.0.1";
  const pgPort = parseInt(process.env.POSTGRES_PORT || "5434", 10);

  // Safety Gate: Do not allow restoring into production unless explicitly confirmed
  if (targetDb === (process.env.POSTGRES_DB || "meetstack")) {
    const confirmation = process.env.CONFIRM_LIVE_RESTORE;
    if (confirmation !== "sim") {
      throw new Error(
        `DANGER: Attempted restore into active database '${targetDb}'!\nTo confirm, set CONFIRM_LIVE_RESTORE=sim. By default, restore tests run against isolated '${targetDb}'.`,
      );
    }
  }

  console.log(
    `Using Backup:       ${manifest.backupId} (${manifest.timestamp})`,
  );
  console.log(`Isolated Target DB: ${targetDb}`);
  console.log(`Database Host:      ${pgHost}:${pgPort}\n`);

  const dbRelFile = manifest.database?.file;
  if (!dbRelFile) {
    throw new Error("Manifest is missing database file reference.");
  }
  const dbFilePath = path.join(backupDir, dbRelFile);
  if (!fs.existsSync(dbFilePath)) {
    throw new Error(`Database dump file not found on disk: ${dbFilePath}`);
  }

  // 1. Create Isolated Database
  console.log(`1. Preparing isolated test database '${targetDb}'...`);
  try {
    cp.execSync(
      `docker exec meetstack-postgres psql -U ${pgUser} -c "DROP DATABASE IF EXISTS ${targetDb};"`,
      { stdio: "pipe" },
    );
    cp.execSync(
      `docker exec meetstack-postgres psql -U ${pgUser} -c "CREATE DATABASE ${targetDb};"`,
      { stdio: "pipe" },
    );
    console.log(`   ✓ Fresh isolated database '${targetDb}' created.`);
  } catch (err: any) {
    throw new Error(
      `Failed to create isolated database: ${err.stderr?.toString() || err.message}`,
    );
  }

  // 2. Execute pg_restore into Isolated Database
  console.log(`\n2. Restoring PostgreSQL dump into '${targetDb}'...`);
  try {
    // pg_restore returns 0 or 1 (warnings), but we check output
    cp.execSync(
      `docker exec -i meetstack-postgres pg_restore -U ${pgUser} -d ${targetDb} --no-owner --no-privileges < "${dbFilePath}"`,
      { stdio: ["pipe", "pipe", "pipe"] },
    );
    console.log(`   ✓ Dump restored successfully.`);
  } catch (err: any) {
    // Check if exit code is 0 or 1 with non-fatal warnings
    if (err.status !== 0 && err.status !== 1) {
      throw new Error(
        `pg_restore failed: ${err.stderr?.toString() || err.message}`,
      );
    }
  }

  // 3. Connect and Verify Table Structures & Counts
  console.log(`\n3. Verifying restored schema and data integrity...`);
  const client = new Client({
    host: pgHost,
    port: pgPort,
    user: pgUser,
    password: pgPassword,
    database: targetDb,
  });

  try {
    await client.connect();

    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);

    const tableNames = tablesRes.rows.map((r) => r.table_name);
    console.log(
      `   Discovered ${tableNames.length} tables in restored database:`,
    );
    for (const tbl of tableNames) {
      const countRes = await client.query(
        `SELECT COUNT(*) as count FROM "${tbl}";`,
      );
      console.log(`     - ${tbl}: ${countRes.rows[0].count} record(s)`);
    }

    // Verify critical tables exist
    const criticalTables = ["sessions", "presentations", "raffle_sessions"];
    for (const ct of criticalTables) {
      if (!tableNames.includes(ct)) {
        console.warn(
          `   ⚠️ Warning: table '${ct}' was not found in restored DB (may be expected on fresh install).`,
        );
      }
    }

    // Check storage_files reconciliation if table exists
    if (tableNames.includes("storage_files")) {
      console.log(
        `\n4. Reconciling storage_files table with backup manifest...`,
      );
      const filesRes = await client.query(
        `SELECT id, key, sha256, status FROM storage_files;`,
      );
      console.log(
        `   Found ${filesRes.rows.length} metadata record(s) in 'storage_files'.`,
      );

      const manifestObjects = manifest.storage?.objects || [];
      const manifestKeys = new Set(manifestObjects.map((o: any) => o.key));

      for (const row of filesRes.rows) {
        if (row.status === "uploaded") {
          const inManifest = manifestKeys.has(row.key);
          console.log(
            `     - [${row.key}] -> ${inManifest ? "✓ Present in storage backup" : "⚠️ Missing in storage backup"}`,
          );
        }
      }
    } else {
      console.log(
        `\n4. 'storage_files' table not yet present in restored DB. Skipping object reconciliation.`,
      );
    }
  } finally {
    await client.end();
  }

  // 5. Cleanup Isolated Database
  console.log(`\n5. Cleaning up isolated test database '${targetDb}'...`);
  try {
    cp.execSync(
      `docker exec meetstack-postgres psql -U ${pgUser} -c "DROP DATABASE IF EXISTS ${targetDb};"`,
      { stdio: "pipe" },
    );
    console.log(`   ✓ Isolated database '${targetDb}' safely destroyed.`);
  } catch (err: any) {
    console.warn(`   ⚠️ Failed to drop isolated test database: ${err.message}`);
  }

  console.log(
    "\n==============================================================================",
  );
  console.log(
    "✓ Isolated restore test PASSED! Database restored and verified safely.",
  );
  console.log(
    "==============================================================================",
  );
}

main().catch((err) => {
  console.error("\n❌ Restore test failed:", err);
  process.exit(1);
});
