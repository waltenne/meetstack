import { SessionSchema, type Session } from "@meetstack/contracts";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { sessions } from "../db/schema.js";
import { SessionCodeConflictError } from "../errors.js";
import type { SessionStore } from "../session-store.js";

export class PostgresSessionRepository implements SessionStore {
  constructor(
    private readonly db: Pick<Database, "insert" | "select" | "delete">,
  ) {}

  async save(input: Session): Promise<void> {
    const session = SessionSchema.parse(input);
    const values = {
      id: session.id,
      code: session.publicCode,
      toolId: session.toolId,
      status: session.status,
      config: session.metadata ?? null,
      version: session.version,
      createdAt: new Date(session.createdAt),
      expiresAt: session.expiresAt ? new Date(session.expiresAt) : null,
      updatedAt: new Date(),
    };
    try {
      await this.db
        .insert(sessions)
        .values(values)
        .onConflictDoUpdate({ target: sessions.id, set: values });
    } catch (error) {
      const pgErr = error as {
        code?: string;
        constraint?: string;
        cause?: { code?: string; constraint?: string };
      };
      const code = pgErr.code ?? pgErr.cause?.code;
      const constraint = pgErr.constraint ?? pgErr.cause?.constraint;
      if (code === "23505" && constraint === "sessions_code_unique") {
        throw new SessionCodeConflictError(session.publicCode);
      }
      throw error;
    }
  }

  private toSession(row: typeof sessions.$inferSelect): Session {
    return SessionSchema.parse({
      id: row.id,
      publicCode: row.code,
      toolId: row.toolId,
      status: row.status,
      metadata: row.config ?? undefined,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt?.toISOString(),
    });
  }

  async findById(id: string): Promise<Session | undefined> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, id), this.unexpired()))
      .limit(1);
    return row ? this.toSession(row) : undefined;
  }

  async findByPublicCode(publicCode: string): Promise<Session | undefined> {
    const [row] = await this.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.code, publicCode.toUpperCase().trim()),
          this.unexpired(),
        ),
      )
      .limit(1);
    return row ? this.toSession(row) : undefined;
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(sessions)
      .where(eq(sessions.id, id))
      .returning({ id: sessions.id });
    return deleted.length > 0;
  }

  async listActive(toolId?: string): Promise<Session[]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(
        and(this.unexpired(), toolId ? eq(sessions.toolId, toolId) : undefined),
      );
    return rows.map((row) => this.toSession(row));
  }

  async clear(): Promise<void> {
    await this.db.delete(sessions);
  }

  private unexpired() {
    return or(isNull(sessions.expiresAt), sql`${sessions.expiresAt} > now()`);
  }
}
