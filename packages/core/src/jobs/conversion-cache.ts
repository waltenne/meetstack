import { createHash, randomUUID } from "node:crypto";
import { and, eq, lte } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { conversionCache } from "../db/schema.js";

export interface ConversionCacheKey {
  workspaceId: string;
  ownerId: string;
  contentHash: string;
  format: string;
  converterVersion: string;
  paramsHash: string;
}

export interface ConversionCacheEntry extends ConversionCacheKey {
  id: string;
  artifactKeys: string[];
  slideCount: number;
  metadata: Record<string, unknown>;
  createdAt: Date;
  lastAccessedAt: Date;
  expiresAt: Date | null;
}

export function computeConversionParamsHash(
  params: Record<string, unknown>,
): string {
  const canonical = JSON.stringify(
    Object.keys(params)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = params[key];
        return acc;
      }, {}),
  );
  return createHash("sha256").update(canonical).digest("hex");
}

export interface ConversionCacheRepository {
  lookup(key: ConversionCacheKey): Promise<ConversionCacheEntry | undefined>;
  save(
    entry: Omit<ConversionCacheEntry, "id" | "createdAt" | "lastAccessedAt">,
  ): Promise<ConversionCacheEntry>;
  purgeExpired(now?: Date): Promise<number>;
}

export class InMemoryConversionCacheRepository
  implements ConversionCacheRepository
{
  private readonly entries = new Map<string, ConversionCacheEntry>();

  private compositeKey(key: ConversionCacheKey): string {
    return [
      key.workspaceId,
      key.ownerId,
      key.contentHash,
      key.format,
      key.converterVersion,
      key.paramsHash,
    ].join(":");
  }

  async lookup(key: ConversionCacheKey) {
    const k = this.compositeKey(key);
    const entry = this.entries.get(k);
    if (!entry) return undefined;
    if (entry.expiresAt && entry.expiresAt.getTime() <= Date.now()) {
      this.entries.delete(k);
      return undefined;
    }
    entry.lastAccessedAt = new Date();
    return structuredClone(entry);
  }

  async save(
    input: Omit<ConversionCacheEntry, "id" | "createdAt" | "lastAccessedAt">,
  ) {
    const now = new Date();
    const entry: ConversionCacheEntry = {
      ...structuredClone(input),
      id: randomUUID(),
      createdAt: now,
      lastAccessedAt: now,
    };
    this.entries.set(this.compositeKey(entry), structuredClone(entry));
    return entry;
  }

  async purgeExpired(now = new Date()) {
    let removed = 0;
    for (const [k, entry] of this.entries.entries()) {
      if (entry.expiresAt && entry.expiresAt.getTime() <= now.getTime()) {
        this.entries.delete(k);
        removed++;
      }
    }
    return removed;
  }
}

export class PostgresConversionCacheRepository
  implements ConversionCacheRepository
{
  constructor(private readonly db: Database) {}

  async lookup(key: ConversionCacheKey) {
    const [row] = await this.db
      .select()
      .from(conversionCache)
      .where(
        and(
          eq(conversionCache.workspaceId, key.workspaceId),
          eq(conversionCache.ownerId, key.ownerId),
          eq(conversionCache.contentHash, key.contentHash),
          eq(conversionCache.format, key.format),
          eq(conversionCache.converterVersion, key.converterVersion),
          eq(conversionCache.paramsHash, key.paramsHash),
        ),
      )
      .limit(1);
    if (!row) return undefined;
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
      return undefined;
    }
    await this.db
      .update(conversionCache)
      .set({ lastAccessedAt: new Date() })
      .where(eq(conversionCache.id, row.id));
    return row;
  }

  async save(
    input: Omit<ConversionCacheEntry, "id" | "createdAt" | "lastAccessedAt">,
  ) {
    const now = new Date();
    const [row] = await this.db
      .insert(conversionCache)
      .values({
        workspaceId: input.workspaceId,
        ownerId: input.ownerId,
        contentHash: input.contentHash,
        format: input.format,
        converterVersion: input.converterVersion,
        paramsHash: input.paramsHash,
        artifactKeys: input.artifactKeys,
        slideCount: input.slideCount,
        metadata: input.metadata,
        createdAt: now,
        lastAccessedAt: now,
        expiresAt: input.expiresAt,
      })
      .onConflictDoUpdate({
        target: [
          conversionCache.workspaceId,
          conversionCache.ownerId,
          conversionCache.contentHash,
          conversionCache.format,
          conversionCache.converterVersion,
          conversionCache.paramsHash,
        ],
        set: {
          artifactKeys: input.artifactKeys,
          slideCount: input.slideCount,
          metadata: input.metadata,
          lastAccessedAt: now,
          expiresAt: input.expiresAt,
        },
      })
      .returning();
    return row!;
  }

  async purgeExpired(now = new Date()) {
    const deleted = await this.db
      .delete(conversionCache)
      .where(lte(conversionCache.expiresAt, now))
      .returning({ id: conversionCache.id });
    return deleted.length;
  }
}
