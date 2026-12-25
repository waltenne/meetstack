import { readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { S3StorageAdapter } from "./s3-storage-adapter.js";

export interface StorageCleanupReport {
  abortedMultipartUploads: number;
  removedTempDirs: number;
  removedOrphanObjects: number;
  skippedReferencedObjects: number;
  errors: number;
}

export interface StorageLifecycleOptions {
  /** Minimum age in ms before an incomplete multipart upload is aborted (default: 6h) */
  multipartMaxAgeMs?: number;
  /** Minimum age in ms before a meetstack-* temp dir in tmpdir() is removed (default: 2h) */
  tempDirMaxAgeMs?: number;
  /** Dry-run mode reports counts without deleting anything */
  dryRun?: boolean;
}

const MEETSTACK_TEMP_PREFIXES = [
  "meetstack-upload-",
  "meetstack-import-",
  "meetstack-gslides-",
  "meetstack-slidev-up-",
  "meetstack-converter-probe-",
];

export class StorageLifecycleManager {
  constructor(private readonly storage?: S3StorageAdapter) {}

  async cleanupIncompleteMultipartUploads(
    options: StorageLifecycleOptions = {},
  ): Promise<{ aborted: number; errors: number }> {
    if (!this.storage) return { aborted: 0, errors: 0 };
    const maxAgeMs = options.multipartMaxAgeMs ?? 6 * 60 * 60 * 1000;
    const cutoff = Date.now() - maxAgeMs;
    let aborted = 0;
    let errors = 0;
    const uploads = await this.storage.listMultipartUploads();
    for (const upload of uploads) {
      const initiatedMs = upload.initiated?.getTime() ?? 0;
      if (initiatedMs > cutoff) continue;
      if (options.dryRun) {
        aborted++;
        continue;
      }
      try {
        await this.storage.abortMultipartUpload(upload.key, upload.uploadId);
        aborted++;
      } catch {
        errors++;
      }
    }
    return { aborted, errors };
  }

  async cleanupExpiredTempDirectories(
    options: StorageLifecycleOptions = {},
    baseTmpDir = tmpdir(),
  ): Promise<{ removed: number; errors: number }> {
    const maxAgeMs = options.tempDirMaxAgeMs ?? 2 * 60 * 60 * 1000;
    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    let errors = 0;
    try {
      const entries = await readdir(baseTmpDir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          !entry.isDirectory() ||
          !MEETSTACK_TEMP_PREFIXES.some((p) => entry.name.startsWith(p))
        ) {
          continue;
        }
        const fullPath = join(baseTmpDir, entry.name);
        try {
          const info = await stat(fullPath);
          if (info.mtimeMs > cutoff) continue;
          if (!options.dryRun) {
            await rm(fullPath, { recursive: true, force: true });
          }
          removed++;
        } catch {
          errors++;
        }
      }
    } catch {
      errors++;
    }
    return { removed, errors };
  }

  async cleanupOrphanObjects(
    prefix: string,
    referencedKeys: Set<string>,
    options: StorageLifecycleOptions & { minAgeMs?: number } = {},
  ): Promise<{ removed: number; skipped: number; errors: number }> {
    if (!this.storage) return { removed: 0, skipped: 0, errors: 0 };
    const minAgeMs = options.minAgeMs ?? 60 * 60 * 1000;
    const cutoff = Date.now() - minAgeMs;
    let continuationToken: string | undefined;
    let removed = 0;
    let skipped = 0;
    let errors = 0;
    const toDelete: string[] = [];

    do {
      const page = await this.storage.listObjects(prefix, continuationToken);
      for (const obj of page.objects) {
        if (referencedKeys.has(obj.key)) {
          skipped++;
          continue;
        }
        const modifiedMs = obj.lastModified?.getTime() ?? Date.now();
        if (modifiedMs > cutoff) {
          skipped++;
          continue;
        }
        toDelete.push(obj.key);
      }
      continuationToken = page.nextContinuationToken;
    } while (continuationToken);

    if (options.dryRun) {
      return { removed: toDelete.length, skipped, errors: 0 };
    }

    if (toDelete.length > 0) {
      const result = await this.storage.deleteBatch(toDelete);
      removed += result.deleted;
      errors += result.errors;
    }
    return { removed, skipped, errors };
  }

  async runMaintenance(
    referencedKeys: Set<string>,
    options: StorageLifecycleOptions = {},
  ): Promise<StorageCleanupReport> {
    const [multipart, tempDirs, orphans] = await Promise.all([
      this.cleanupIncompleteMultipartUploads(options),
      this.cleanupExpiredTempDirectories(options),
      this.cleanupOrphanObjects("tmp/", referencedKeys, options),
    ]);
    return {
      abortedMultipartUploads: multipart.aborted,
      removedTempDirs: tempDirs.removed,
      removedOrphanObjects: orphans.removed,
      skippedReferencedObjects: orphans.skipped,
      errors: multipart.errors + tempDirs.errors + orphans.errors,
    };
  }
}
