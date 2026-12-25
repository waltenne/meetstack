import { randomBytes, randomInt, randomUUID } from "node:crypto";
import {
  CreateSessionInput,
  CreateSessionInputSchema,
  Session,
} from "@meetstack/contracts";
import { SessionCodeConflictError, SessionNotFoundError } from "./errors.js";
import { InMemorySessionStore, SessionStore } from "./session-store.js";

/**
 * 32-character alphabet omitting ambiguous glyphs:
 * Excludes 0 (zero), O (letter O), 1 (one), I (letter I)
 */
export const CODE_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generates a cryptographically secure 6-character session public code.
 */
export function generatePublicCode(length: number = 6): string {
  let code = "";
  const charsetLength = CODE_CHARSET.length;
  for (let i = 0; i < length; i++) {
    const idx = randomInt(0, charsetLength);
    code += CODE_CHARSET[idx];
  }
  return code;
}

export class SessionService {
  constructor(
    private readonly store: SessionStore = new InMemorySessionStore(),
  ) {}

  /**
   * Creates a new interactive session for a tool.
   */
  public async createSession(input: CreateSessionInput): Promise<Session> {
    const validated = CreateSessionInputSchema.parse(input);

    const id = randomUUID();
    const now = new Date();
    const createdAt = now.toISOString();

    let expiresAt: string | undefined = undefined;
    if (validated.expiresInSeconds) {
      expiresAt = new Date(
        now.getTime() + validated.expiresInSeconds * 1000,
      ).toISOString();
    }

    const maxAttempts = 10;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const candidate =
        attempt < maxAttempts - 1
          ? generatePublicCode(6)
          : randomBytes(3).toString("hex").toUpperCase();
      const existing = await this.store.findByPublicCode(candidate);
      if (existing) {
        continue;
      }

      const session: Session = {
        id,
        publicCode: candidate,
        toolId: validated.toolId,
        status: "pending",
        createdAt,
        expiresAt,
        version: 1,
        metadata: validated.metadata || {},
      };

      try {
        await this.store.save(session);
        return session;
      } catch (err) {
        if (err instanceof SessionCodeConflictError) {
          continue;
        }
        throw err;
      }
    }

    throw new SessionCodeConflictError("EXHAUSTED");
  }

  /**
   * Retrieves a session by its internal UUID.
   */
  public async getSession(id: string): Promise<Session | undefined> {
    return this.store.findById(id);
  }

  /**
   * Retrieves a session by its internal UUID or throws SessionNotFoundError.
   */
  public async getSessionOrThrow(id: string): Promise<Session> {
    const session = await this.getSession(id);
    if (!session) {
      throw new SessionNotFoundError(id);
    }
    return session;
  }

  /**
   * Retrieves a session by its 6-character public code.
   */
  public async getSessionByPublicCode(
    code: string,
  ): Promise<Session | undefined> {
    return this.store.findByPublicCode(code.toUpperCase().trim());
  }

  /**
   * Activates a session.
   */
  public async activateSession(id: string): Promise<Session> {
    const session = await this.getSessionOrThrow(id);
    const updated: Session = {
      ...session,
      status: "active",
      version: session.version + 1,
    };
    await this.store.save(updated);
    return updated;
  }

  /**
   * Ends/closes a session.
   */
  public async closeSession(id: string): Promise<Session> {
    const session = await this.getSessionOrThrow(id);
    const updated: Session = {
      ...session,
      status: "finished",
      version: session.version + 1,
    };
    await this.store.save(updated);
    return updated;
  }
}
