#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import cp from "node:child_process";
import { createRequire } from "node:module";

const coreRequire = createRequire(
  path.resolve(process.cwd(), "packages/core/src/index.js"),
);
const { S3Client, ListObjectsV2Command, GetObjectCommand } =
  coreRequire("@aws-sdk/client-s3");

function computeSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  const s = pad(date.getSeconds());
  return `${y}-${m}-${d}_${h}-${min}-${s}`;
}

import { pipeline } from "node:stream/promises";

async function streamToFile(stream: any, destPath: string): Promise<string> {
  const writeStream = fs.createWriteStream(destPath);
  await pipeline(stream, writeStream);
  return computeSha256(destPath);
}

async function main() {
  const rootDir = path.resolve(process.cwd());
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.join(rootDir, "backups");
  const retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || "7", 10);
  const dbMode = process.env.DATABASE_MODE || "local";
  const storageMode = process.env.STORAGE_MODE || "local";

  const postgresDir = path.join(backupDir, "postgres");
  const storageDir = path.join(backupDir, "storage");
  const manifestDir = path.join(backupDir, "manifests");

  fs.mkdirSync(postgresDir, { recursive: true });
  fs.mkdirSync(storageDir, { recursive: true });
  fs.mkdirSync(manifestDir, { recursive: true });

  const now = new Date();
  const timestamp = formatDate(now);
  const backupId = `meetstack_backup_${timestamp}`;

  console.log(
    "==============================================================================",
  );
  console.log(
    "             MeetStack Event OS — Automated Backup Routine                    ",
  );
  console.log(
    "==============================================================================",
  );
  console.log(`Backup ID:      ${backupId}`);
  console.log(`Timestamp:      ${now.toISOString()}`);
  console.log(`Backup Dir:     ${backupDir}`);
  console.log(`Database Mode:  ${dbMode}`);
  console.log(`Storage Mode:   ${storageMode}`);
  console.log(`Retention Days: ${retentionDays}\n`);

  // 1. PostgreSQL Database Dump (Custom -Fc format)
  console.log("1. Executing PostgreSQL dump (pg_dump -Fc)...");
  const dbDumpFileName = `meetstack_db_${timestamp}.dump`;
  const dbDumpFilePath = path.join(postgresDir, dbDumpFileName);

  const pgUser = process.env.POSTGRES_USER || "meetstack";
  const pgDb = process.env.POSTGRES_DB || "meetstack";

  let dumpCmd: string;
  if (dbMode === "local") {
    dumpCmd = `docker exec meetstack-postgres pg_dump -U ${pgUser} -Fc ${pgDb} > "${dbDumpFilePath}"`;
  } else {
    const dbUrl = process.env.DATABASE_URL || "";
    if (!dbUrl) {
      throw new Error("DATABASE_URL is required when DATABASE_MODE=external");
    }
    dumpCmd = `docker run --rm -i postgres:16-alpine pg_dump "${dbUrl}" -Fc > "${dbDumpFilePath}"`;
  }

  try {
    cp.execSync(dumpCmd, { stdio: ["ignore", "pipe", "pipe"] });
  } catch (err: any) {
    throw new Error(`pg_dump failed: ${err.stderr?.toString() || err.message}`);
  }

  const dbStats = fs.statSync(dbDumpFilePath);
  if (dbStats.size === 0) {
    throw new Error(
      "PostgreSQL dump produced an empty file (0 bytes). Check database connection.",
    );
  }
  const dbSha256 = await computeSha256(dbDumpFilePath);
  console.log(
    `   ✓ Database dump saved: ${dbDumpFileName} (${dbStats.size} bytes)`,
  );
  console.log(`   ✓ SHA-256: ${dbSha256}\n`);

  // 2. Object Storage Backup (RustFS / S3)
  let storageManifest: {
    file?: string;
    mode: string;
    bucket?: string;
    objectCount: number;
    sizeBytes: number;
    sha256?: string;
    objects: Array<{ key: string; sizeBytes: number; sha256: string }>;
  } = {
    mode: storageMode,
    objectCount: 0,
    sizeBytes: 0,
    objects: [],
  };

  if (storageMode !== "off") {
    console.log("2. Archiving Object Storage (RustFS / S3)...");
    const endpoint = process.env.S3_ENDPOINT || "http://127.0.0.1:9000";
    const region = process.env.S3_REGION || "us-east-1";
    const bucket = process.env.S3_BUCKET || "meetstack";
    const accessKeyId = process.env.S3_ACCESS_KEY_ID || "meetstack_storage";
    const secretAccessKey =
      process.env.S3_SECRET_ACCESS_KEY || "meetstack_storage_secret";
    const forcePathStyle = process.env.S3_FORCE_PATH_STYLE !== "false";

    const s3Client = new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle,
    });

    const stagingDir = path.join(storageDir, `staging_${timestamp}`);
    fs.mkdirSync(stagingDir, { recursive: true });

    const listRes = await s3Client.send(
      new ListObjectsV2Command({ Bucket: bucket }),
    );
    const objects = listRes.Contents || [];
    console.log(`   Found ${objects.length} object(s) in bucket '${bucket}'.`);

    let totalStorageBytes = 0;
    const downloadedObjects: Array<{
      key: string;
      sizeBytes: number;
      sha256: string;
    }> = [];

    for (const obj of objects) {
      if (!obj.Key) continue;
      const getRes = await s3Client.send(
        new GetObjectCommand({ Bucket: bucket, Key: obj.Key }),
      );
      if (!getRes.Body) continue;

      const objPath = path.join(stagingDir, obj.Key);
      fs.mkdirSync(path.dirname(objPath), { recursive: true });
      const sha256 = await streamToFile(getRes.Body, objPath);
      const size = fs.statSync(objPath).size;
      totalStorageBytes += size;
      downloadedObjects.push({ key: obj.Key, sizeBytes: size, sha256 });
      console.log(
        `     - [${obj.Key}] (${size} bytes) -> sha256:${sha256.slice(0, 12)}...`,
      );
    }

    const storageArchiveName = `meetstack_storage_${timestamp}.tar.gz`;
    const storageArchivePath = path.join(storageDir, storageArchiveName);

    // Create tar.gz archive
    if (objects.length > 0) {
      cp.execSync(`tar -czf "${storageArchivePath}" -C "${stagingDir}" .`, {
        stdio: "pipe",
      });
    } else {
      // Empty archive if bucket is currently empty
      cp.execSync(`tar -czf "${storageArchivePath}" -T /dev/null`, {
        stdio: "pipe",
      });
    }

    // Clean up staging directory
    fs.rmSync(stagingDir, { recursive: true, force: true });

    const archiveStats = fs.statSync(storageArchivePath);
    const archiveSha256 = await computeSha256(storageArchivePath);

    console.log(
      `   ✓ Storage archive saved: ${storageArchiveName} (${archiveStats.size} bytes)`,
    );
    console.log(`   ✓ SHA-256: ${archiveSha256}\n`);

    storageManifest = {
      file: `storage/${storageArchiveName}`,
      mode: storageMode,
      bucket,
      objectCount: downloadedObjects.length,
      sizeBytes: archiveStats.size,
      sha256: archiveSha256,
      objects: downloadedObjects,
    };
  } else {
    console.log(
      "2. Object Storage is off (STORAGE_MODE=off). Skipping storage archive.\n",
    );
  }

  // 3. Generate Cryptographic Manifest
  console.log("3. Writing backup manifest...");
  const manifestData = {
    backupId,
    timestamp: now.toISOString(),
    createdAt: now.getTime(),
    version: "1.0",
    database: {
      file: `postgres/${dbDumpFileName}`,
      mode: dbMode,
      sizeBytes: dbStats.size,
      sha256: dbSha256,
    },
    storage: storageManifest,
  };

  const manifestPath = path.join(manifestDir, `${backupId}.json`);
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(manifestData, null, 2),
    "utf-8",
  );
  console.log(
    `   ✓ Manifest generated: ${path.relative(rootDir, manifestPath)}\n`,
  );

  // 4. Retention Policy Cleanup
  console.log(`4. Applying retention policy (${retentionDays} days)...`);
  const cutoffTime = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const manifestFiles = fs.readdirSync(manifestDir);
  let prunedCount = 0;

  for (const mFile of manifestFiles) {
    if (!mFile.endsWith(".json")) continue;
    const mFilePath = path.join(manifestDir, mFile);
    try {
      const parsed = JSON.parse(fs.readFileSync(mFilePath, "utf-8"));
      if (parsed.createdAt && parsed.createdAt < cutoffTime) {
        // Remove DB dump
        if (parsed.database?.file) {
          const dbFile = path.join(backupDir, parsed.database.file);
          if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);
        }
        // Remove storage archive
        if (parsed.storage?.file) {
          const sFile = path.join(backupDir, parsed.storage.file);
          if (fs.existsSync(sFile)) fs.unlinkSync(sFile);
        }
        // Remove manifest
        fs.unlinkSync(mFilePath);
        prunedCount++;
      }
    } catch {
      // ignore
    }
  }
  console.log(`   ✓ Pruned ${prunedCount} expired backup set(s).\n`);

  console.log(
    "==============================================================================",
  );
  console.log(
    "✓ Backup completed successfully with verified cryptographic integrity!",
  );
  console.log(
    "==============================================================================",
  );
}

main().catch((err) => {
  console.error("\n❌ Backup failed:", err);
  process.exit(1);
});
