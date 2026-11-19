import { RaffleSession } from "../domain/raffle-session.js";

export interface RaffleRepository {
  findBySessionId(sessionId: string): Promise<RaffleSession | undefined>;
  findByPublicCode(publicCode: string): Promise<RaffleSession | undefined>;
  save(session: RaffleSession): Promise<void>;
}

export class InMemoryRaffleRepository implements RaffleRepository {
  private readonly sessions = new Map<string, RaffleSession>();
  private readonly codeIndex = new Map<string, string>();

  public async findBySessionId(
    sessionId: string,
  ): Promise<RaffleSession | undefined> {
    const session = this.sessions.get(sessionId);
    return session ? structuredClone(session) : undefined;
  }

  public async findByPublicCode(
    publicCode: string,
  ): Promise<RaffleSession | undefined> {
    const id = this.codeIndex.get(publicCode.toUpperCase().trim());
    if (!id) return undefined;
    return this.findBySessionId(id);
  }

  public async save(session: RaffleSession): Promise<void> {
    this.sessions.set(session.sessionId, structuredClone(session));
    this.codeIndex.set(
      session.publicCode.toUpperCase().trim(),
      session.sessionId,
    );
  }
}
