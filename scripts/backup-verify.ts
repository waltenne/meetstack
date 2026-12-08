#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import cp from "node:child_process";

function computeSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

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
    "             MeetStack Event OS — Backup Integrity Verification               ",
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

  // Pick latest manifest
  manifestFiles.sort().reverse();
  const latestManifestFile = manifestFiles[0];
  const manifestPath = path.join(manifestDir, latestManifestFile);
  console.log(`Verifying manifest: ${path.relative(rootDir, manifestPath)}`);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  console.log(`Backup ID:          ${manifest.backupId}`);
  console.log(`Created At:         ${manifest.timestamp}\n`);

  // 1. Verify PostgreSQL Dump
  console.log("1. Verifying PostgreSQL Dump...");
  const dbRelFile = manifest.database?.file;
  if (!dbRelFile) {
    throw new Error("Manifest is missing database file reference.");
  }
  const dbFilePath = path.join(backupDir, dbRelFile);
  if (!fs.existsSync(dbFilePath)) {
    throw new Error(`Database dump file not found on disk: ${dbFilePath}`);
  }

  const computedDbSha256 = await computeSha256(dbFilePath);
  if (computedDbSha256 !== manifest.database.sha256) {
    throw new Error(
      `PostgreSQL dump checksum mismatch!\nExpected: ${manifest.database.sha256}\nComputed: ${computedDbSha256}`,
    );
  }
  console.log(`   ✓ SHA-256 match: ${computedDbSha256}`);

  // Test pg_restore TOC verification
  try {
    const tocOutput = cp
      .execSync(
        `docker exec -i meetstack-postgres pg_restore --list < "${dbFilePath}"`,
        { stdio: ["pipe", "pipe", "pipe"] },
      )
      .toString();
    const tocEntries = tocOutput
      .split("\n")
      .filter((l) => l.trim() && !l.startsWith(";"));
    console.log(
      `   ✓ pg_restore TOC valid (${tocEntries.length} entries parsed).`,
    );
  } catch (err: any) {
    throw new Error(
      `pg_restore TOC inspection failed: ${err.stderr?.toString() || err.message}`,
    );
  }

  // 2. Verify Storage Archive (if storage was enabled)
  if (manifest.storage && manifest.storage.mode !== "off") {
    console.log("\n2. Verifying Object Storage Archive...");
    const storageRelFile = manifest.storage.file;
    if (!storageRelFile) {
      throw new Error(
        "Manifest indicates storage was archived but no file is listed.",
      );
    }
    const storageFilePath = path.join(backupDir, storageRelFile);
    if (!fs.existsSync(storageFilePath)) {
      throw new Error(
        `Storage archive file not found on disk: ${storageFilePath}`,
      );
    }

    const computedStorageSha256 = await computeSha256(storageFilePath);
    if (computedStorageSha256 !== manifest.storage.sha256) {
      throw new Error(
        `Storage archive checksum mismatch!\nExpected: ${manifest.storage.sha256}\nComputed: ${computedStorageSha256}`,
      );
    }
    console.log(`   ✓ Archive SHA-256 match: ${computedStorageSha256}`);

    // Extract archive to temp folder and verify individual file checksums
    const tempExtractDir = path.join(backupDir, `verify_tmp_${Date.now()}`);
    fs.mkdirSync(tempExtractDir, { recursive: true });

    try {
      cp.execSync(`tar -xzf "${storageFilePath}" -C "${tempExtractDir}"`, {
        stdio: "pipe",
      });
      const objects: Array<{ key: string; sizeBytes: number; sha256: string }> =
        manifest.storage.objects || [];
      console.log(
        `   Verifying ${objects.length} contained object checksum(s)...`,
      );

      for (const obj of objects) {
        const extractedObjPath = path.join(tempExtractDir, obj.key);
        if (!fs.existsSync(extractedObjPath)) {
          throw new Error(
            `Object '${obj.key}' listed in manifest was missing in extracted tarball!`,
          );
        }
        const objSha = await computeSha256(extractedObjPath);
        if (objSha !== obj.sha256) {
          throw new Error(
            `Object '${obj.key}' checksum mismatch!\nExpected: ${obj.sha256}\nGot: ${objSha}`,
          );
        }
        console.log(`     ✓ [${obj.key}] checksum verified.`);
      }
      console.log(`   ✓ All ${objects.length} objects verified successfully.`);
    } finally {
      fs.rmSync(tempExtractDir, { recursive: true, force: true });
    }
  } else {
    console.log("\n2. Storage backup was off. Skipped.");
  }

  console.log(
    "\n==============================================================================",
  );
  console.log(
    "✓ Backup integrity verification PASSED! All checksums and TOC valid.",
  );
  console.log(
    "==============================================================================",
  );
}

main().catch((err) => {
  console.error("\n❌ Backup verification failed:", err);
  process.exit(1);
});
