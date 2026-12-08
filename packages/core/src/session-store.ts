import { Session } from "@meetstack/contracts";

export interface SessionStore {
  save(session: Session): Promise<void>;
  findById(id: string): Promise<Session | undefined>;
  findByPublicCode(publicCode: string): Promise<Session | undefined>;
  delete(id: string): Promise<boolean>;
  listActive(toolId?: string): Promise<Session[]>;
  clear(): Promise<void>;
}

export class InMemorySessionStore implements SessionStore {
  private readonly sessionsById = new Map<string, Session>();
  private readonly idByPublicCode = new Map<string, string>();

  public async save(session: Session): Promise<void> {
    this.sessionsById.set(session.id, { ...session });
    this.idByPublicCode.set(session.publicCode, session.id);
  }

  public async findById(id: string): Promise<Session | undefined> {
    const session = this.sessionsById.get(id);
    if (!session) return undefined;

    if (
      session.expiresAt &&
      new Date(session.expiresAt).getTime() < Date.now()
    ) {
      await this.delete(id);
      return undefined;
    }

    return { ...session };
  }

  public async findByPublicCode(
    publicCode: string,
  ): Promise<Session | undefined> {
    const id = this.idByPublicCode.get(publicCode.toUpperCase().trim());
    if (!id) return undefined;
    return this.findById(id);
  }

  public async delete(id: string): Promise<boolean> {
    const session = this.sessionsById.get(id);
    if (!session) return false;

    this.sessionsById.delete(id);
    this.idByPublicCode.delete(session.publicCode);
    return true;
  }

  public async listActive(toolId?: string): Promise<Session[]> {
    const now = Date.now();
    const active: Session[] = [];

    for (const [id, session] of this.sessionsById.entries()) {
      if (session.expiresAt && new Date(session.expiresAt).getTime() < now) {
        await this.delete(id);
        continue;
      }
      if (toolId && session.toolId !== toolId) {
        continue;
      }
      active.push({ ...session });
    }

    return active;
  }

  public async clear(): Promise<void> {
    this.sessionsById.clear();
    this.idByPublicCode.clear();
  }
}
