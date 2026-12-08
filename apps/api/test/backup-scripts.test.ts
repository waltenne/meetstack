import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * Covers the failure paths of the operational scripts that run before any
 * Docker interaction. Everything asserted here is observable without a
 * running PostgreSQL container, a live database or an S3 endpoint.
 */

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const tsxBin = path.join(rootDir, "apps/api/node_modules/.bin/tsx");

type ScriptResult = {
  code: number;
  stdout: string;
  stderr: string;
};

type Env = Record<string, string | undefined>;

function runScript(
  script: string,
  env: Env = {},
  cwd = rootDir,
): Promise<ScriptResult> {
  const merged: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return new Promise((resolve) => {
    execFile(
      tsxBin,
      [path.join(rootDir, "scripts", script)],
      { cwd, env: merged, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as { code?: unknown }).code === "number"
            ? (error as { code: number }).code
            : error
              ? 1
              : 0;
        resolve({ code, stdout, stderr });
      },
    );
  });
}

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function manifest(overrides: Record<string, unknown> = {}): unknown {
  return {
    backupId: "meetstack_backup_2026-01-01_00-00-00",
    timestamp: "2026-01-01T00:00:00.000Z",
    database: {
      file: "postgres/meetstack_db_2026-01-01_00-00-00.dump",
      sha256: "0".repeat(64),
    },
    storage: { mode: "off", objectCount: 0, sizeBytes: 0, objects: [] },
    ...overrides,
  };
}

let backupDir: string;

beforeEach(async () => {
  backupDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "meetstack-backup-scripts-"),
  );
});

afterEach(async () => {
  await fs.rm(backupDir, { recursive: true, force: true });
});

async function writeManifest(content: unknown, name = "manifest.json") {
  const dir = path.join(backupDir, "manifests");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), JSON.stringify(content, null, 2));
}

async function writeDump(content: string, relativePath: string) {
  const target = path.join(backupDir, relativePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content);
}

describe("backup-verify script", () => {
  it("fails when the manifest directory does not exist", async () => {
    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `Manifest directory not found at ${path.join(backupDir, "manifests")}. Run 'make backup' first.`,
    );
  });

  it("fails when the manifest directory holds no manifests", async () => {
    await fs.mkdir(path.join(backupDir, "manifests"), { recursive: true });
    await fs.writeFile(path.join(backupDir, "manifests", "notes.txt"), "x");

    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `No backup manifests found in ${path.join(backupDir, "manifests")}. Run 'make backup' first.`,
    );
  });

  it("fails when the manifest omits the database file reference", async () => {
    await writeManifest(manifest({ database: { sha256: "0".repeat(64) } }));

    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "Manifest is missing database file reference.",
    );
  });

  it("fails when the referenced dump is absent from disk", async () => {
    await writeManifest(manifest());

    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `Database dump file not found on disk: ${path.join(backupDir, "postgres", "meetstack_db_2026-01-01_00-00-00.dump")}`,
    );
  });

  it("reports a checksum mismatch for a corrupted dump", async () => {
    const relativePath = "postgres/meetstack_db_2026-01-01_00-00-00.dump";
    await writeDump("dump-payload", relativePath);
    await writeManifest(
      manifest({
        database: { file: relativePath, sha256: "f".repeat(64) },
      }),
    );

    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("PostgreSQL dump checksum mismatch!");
    expect(result.stderr).toContain(`Computed: ${sha256("dump-payload")}`);
  });

  it("passes the checksum gate before attempting the Docker TOC inspection", async () => {
    const relativePath = "postgres/meetstack_db_2026-01-01_00-00-00.dump";
    await writeDump("dump-payload", relativePath);
    await writeManifest(
      manifest({
        database: { file: relativePath, sha256: sha256("dump-payload") },
      }),
    );

    const result = await runScript("backup-verify.ts", {
      BACKUP_DIR: backupDir,
    });

    expect(result.stdout).toContain("Verifying manifest:");
    expect(result.stdout).toContain(`SHA-256 match: ${sha256("dump-payload")}`);
    expect(result.stderr).not.toContain("checksum mismatch");
  });
});

describe("restore-test script", () => {
  it("fails when the manifest directory does not exist", async () => {
    const result = await runScript("restore-test.ts", {
      BACKUP_DIR: backupDir,
      RESTORE_TEST_DB: "meetstack_restore_test",
      CONFIRM_LIVE_RESTORE: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `Manifest directory not found at ${path.join(backupDir, "manifests")}. Run 'make backup' first.`,
    );
  });

  it("fails when the manifest directory holds no manifests", async () => {
    await fs.mkdir(path.join(backupDir, "manifests"), { recursive: true });

    const result = await runScript("restore-test.ts", {
      BACKUP_DIR: backupDir,
      RESTORE_TEST_DB: "meetstack_restore_test",
      CONFIRM_LIVE_RESTORE: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("No backup manifests found in");
  });

  it("refuses to restore into the active database without explicit confirmation", async () => {
    await writeManifest(manifest());

    const result = await runScript("restore-test.ts", {
      BACKUP_DIR: backupDir,
      RESTORE_TEST_DB: "meetstack",
      POSTGRES_DB: "meetstack",
      CONFIRM_LIVE_RESTORE: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "DANGER: Attempted restore into active database 'meetstack'!",
    );
    expect(result.stderr).toContain("CONFIRM_LIVE_RESTORE=sim");
  });

  it("fails on a manifest without a database file reference", async () => {
    await writeManifest(manifest({ database: undefined }));

    const result = await runScript("restore-test.ts", {
      BACKUP_DIR: backupDir,
      RESTORE_TEST_DB: "meetstack_restore_test",
      POSTGRES_DB: "meetstack",
      CONFIRM_LIVE_RESTORE: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "Manifest is missing database file reference.",
    );
  });

  it("fails when the referenced dump is absent from disk", async () => {
    await writeManifest(manifest());

    const result = await runScript("restore-test.ts", {
      BACKUP_DIR: backupDir,
      RESTORE_TEST_DB: "meetstack_restore_test",
      POSTGRES_DB: "meetstack",
      CONFIRM_LIVE_RESTORE: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Database dump file not found on disk:");
  });
});

describe("backup script", () => {
  it("requires DATABASE_URL in external database mode", async () => {
    const result = await runScript("backup.ts", {
      BACKUP_DIR: backupDir,
      DATABASE_MODE: "external",
      DATABASE_URL: undefined,
      STORAGE_MODE: "off",
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "DATABASE_URL is required when DATABASE_MODE=external",
    );
  });

  it("creates the backup directory layout before reaching the database dump", async () => {
    const result = await runScript("backup.ts", {
      BACKUP_DIR: backupDir,
      DATABASE_MODE: "external",
      DATABASE_URL: undefined,
      STORAGE_MODE: "off",
    });

    expect(result.code).toBe(1);
    for (const sub of ["postgres", "storage", "manifests"]) {
      const stats = await fs.stat(path.join(backupDir, sub));
      expect(stats.isDirectory()).toBe(true);
    }
    await expect(fs.readdir(path.join(backupDir, "postgres"))).resolves.toEqual(
      [],
    );
  });
});
