import { and, asc, eq, gt } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { storageFiles } from "../db/schema.js";

export type StorageFile = typeof storageFiles.$inferSelect;

export interface StorageFileRepository {
  create(file: StorageFile): Promise<void>;
  find(id: string): Promise<StorageFile | undefined>;
  list(
    sessionCode: string,
    after?: string,
    limit?: number,
  ): Promise<StorageFile[]>;
  markDeleted(id: string): Promise<void>;
}

export class InMemoryStorageFileRepository implements StorageFileRepository {
  private readonly files = new Map<string, StorageFile>();
  async create(file: StorageFile) {
    if (
      this.files.has(file.id) ||
      [...this.files.values()].some((existing) => existing.key === file.key)
    )
      throw new Error("Duplicate storage file");
    this.files.set(file.id, structuredClone(file));
  }
  async find(id: string) {
    return structuredClone(this.files.get(id));
  }
  async list(sessionCode: string, after?: string, limit = 100) {
    return structuredClone(
      [...this.files.values()]
        .filter(
          (file) =>
            file.sessionCode === sessionCode && (!after || file.id > after),
        )
        .sort((left, right) => left.id.localeCompare(right.id))
        .slice(0, Math.min(100, Math.max(1, limit))),
    );
  }
  async markDeleted(id: string) {
    const file = this.files.get(id);
    if (file)
      this.files.set(id, { ...file, status: "deleted", updatedAt: new Date() });
  }
}

export class PostgresStorageFileRepository implements StorageFileRepository {
  constructor(private readonly db: Database) {}
  async create(file: StorageFile) {
    await this.db.insert(storageFiles).values(file);
  }
  async find(id: string) {
    const [file] = await this.db
      .select()
      .from(storageFiles)
      .where(eq(storageFiles.id, id))
      .limit(1);
    return file;
  }
  async list(sessionCode: string, after?: string, limit = 100) {
    return this.db
      .select()
      .from(storageFiles)
      .where(
        and(
          eq(storageFiles.sessionCode, sessionCode),
          after ? gt(storageFiles.id, after) : undefined,
        ),
      )
      .orderBy(asc(storageFiles.id))
      .limit(Math.min(100, Math.max(1, limit)));
  }
  async markDeleted(id: string) {
    await this.db
      .update(storageFiles)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(eq(storageFiles.id, id));
  }
}
