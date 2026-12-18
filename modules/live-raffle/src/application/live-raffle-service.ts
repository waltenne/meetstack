import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { generatePublicCode } from "@meetstack/core";
import {
  cacheKeys,
  RaffleCodeCollisionError,
  type RafflePersistence,
} from "@meetstack/core/server";
import {
  RaffleCodeSchema,
  RaffleCreateSchema,
  RaffleDrawInputSchema,
  RaffleParticipantInputSchema,
  RafflePublicSnapshotSchema,
  RaffleRegistrationInputSchema,
  RaffleRevealInputSchema,
  type RafflePublicSnapshot,
} from "@meetstack/contracts";
import { z } from "zod";

export class RaffleAccessError extends Error {
  constructor(
    public readonly statusCode: 401 | 403 | 404,
    message: string,
  ) {
    super(message);
  }
}
export interface RaffleReadCache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class LiveRaffleService {
  constructor(
    private readonly repository: RafflePersistence,
    private readonly cache?: RaffleReadCache,
  ) {}

  async create(input: unknown) {
    const options = RaffleCreateSchema.parse(input);
    const hostToken = randomBytes(32).toString("hex");
    const hostTokenHash = createHash("sha256").update(hostToken).digest("hex");
    const id = randomUUID();
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = generatePublicCode();
      try {
        await this.repository.createSession(
          {
            id,
            publicCode: code,
            toolId: "live-raffle",
            status: "active",
            createdAt: new Date().toISOString(),
            version: 1,
          },
          { ...options, hostTokenHash },
        );
        await this.invalidate(code);
        return { id, code, hostToken };
      } catch (error) {
        if (!(error instanceof RaffleCodeCollisionError)) throw error;
      }
    }
    throw new RaffleCodeCollisionError(
      "Unable to allocate a unique session code",
    );
  }

  private async snapshot(code: string): Promise<RafflePublicSnapshot> {
    const snapshot = await this.repository.getSnapshot(
      RaffleCodeSchema.parse(code),
    );
    if (!snapshot) throw new RaffleAccessError(404, "Sorteio não encontrado");
    return snapshot;
  }

  async publicState(code: string): Promise<RafflePublicSnapshot> {
    const normalized = RaffleCodeSchema.parse(code);
    const key = cacheKeys.session(`raffle:${normalized}`);
    const cached = await this.cache?.get<RafflePublicSnapshot>(key);
    if (cached) return RafflePublicSnapshotSchema.parse(cached);
    const snapshot = await this.snapshot(normalized);
    await this.cache?.set(key, snapshot, 3);
    return snapshot;
  }

  async authorize(code: string, token?: string): Promise<RafflePublicSnapshot> {
    if (!token)
      throw new RaffleAccessError(401, "Token do organizador obrigatório");
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new RaffleAccessError(403, "Token do organizador inválido");
    const snapshot = await this.snapshot(code);
    const expected = await this.repository.getHostTokenHash(snapshot.id);
    const actual = createHash("sha256").update(token).digest();
    if (
      !expected ||
      !/^[a-f0-9]{64}$/.test(expected) ||
      !timingSafeEqual(actual, Buffer.from(expected, "hex"))
    )
      throw new RaffleAccessError(403, "Token do organizador inválido");
    return snapshot;
  }

  private async invalidate(code: string) {
    await this.cache?.del(
      cacheKeys.session(`raffle:${RaffleCodeSchema.parse(code)}`),
    );
  }

  async register(code: string, input: unknown) {
    const values = RaffleParticipantInputSchema.parse(input);
    const snapshot = await this.snapshot(code);
    const key = values.phone
      ? await this.repository.getHostTokenHash(snapshot.id)
      : null;
    if (values.phone && !key)
      throw new RaffleAccessError(
        403,
        "Sorteio não aceita inscrições por telefone",
      );
    const phoneHash = values.phone
      ? createHmac("sha256", key!).update(values.phone).digest("hex")
      : undefined;
    const participant = await this.repository.registerParticipant(snapshot.id, {
      name: values.name,
      phoneHash,
    });
    await this.invalidate(code);
    return participant;
  }

  /**
   * Host operations for a server-side module that wraps a raffle and
   * authorizes its own host (Mascot Racer), so it never keeps the raffle host
   * token. Callers must authorize the request themselves: never expose these
   * through a route.
   */
  trustedHost() {
    return {
      admin: async (code: string) => this.adminFor(await this.snapshot(code)),
      registration: async (code: string, input: unknown) =>
        this.registrationFor(await this.snapshot(code), input),
      draw: async (code: string, input: unknown) =>
        this.drawFor(await this.snapshot(code), input),
      reveal: async (code: string, input: unknown) =>
        this.revealFor(await this.snapshot(code), input),
    };
  }

  async registration(code: string, token: string | undefined, input: unknown) {
    return this.registrationFor(await this.authorize(code, token), input);
  }

  private async registrationFor(
    snapshot: RafflePublicSnapshot,
    input: unknown,
  ) {
    const code = snapshot.code;
    const { state } = RaffleRegistrationInputSchema.parse(input);
    await this.repository.setRegistration(snapshot.id, state === "open");
    await this.invalidate(code);
    return this.snapshot(code);
  }

  async draw(code: string, token: string | undefined, input: unknown) {
    return this.drawFor(await this.authorize(code, token), input);
  }

  private async drawFor(snapshot: RafflePublicSnapshot, input: unknown) {
    const code = snapshot.code;
    const options = RaffleDrawInputSchema.parse(input);
    const draw = await this.repository.executeDraw(snapshot.id, {
      ...options,
      revealDelayMs: 5000,
    });
    await this.invalidate(code);
    return {
      roundNumber: draw.roundNumber,
      drawnAt: draw.drawnAt.toISOString(),
      revealAt: draw.revealAt.toISOString(),
    };
  }

  async reveal(code: string, token: string | undefined, input: unknown) {
    return this.revealFor(await this.authorize(code, token), input);
  }

  private async revealFor(snapshot: RafflePublicSnapshot, input: unknown) {
    const code = snapshot.code;
    const { roundNumber } = RaffleRevealInputSchema.parse(input);
    const result = await this.repository.revealDraw(snapshot.id, roundNumber);
    const history = await this.repository.getRevealedHistory(snapshot.id);
    const round = history.find((entry) => entry.roundNumber === roundNumber);
    if (!round) throw new RaffleAccessError(404, "Rodada não encontrada");
    await this.invalidate(code);
    return {
      roundNumber,
      winnerParticipantIds: result.winnerParticipantIds,
      winners: round.winners,
    };
  }

  async history(code: string) {
    const snapshot = await this.snapshot(code);
    return { rounds: await this.repository.getRevealedHistory(snapshot.id) };
  }

  async result(code: string, participantId: string) {
    z.string().uuid().parse(participantId);
    const snapshot = await this.snapshot(code);
    if (!(await this.repository.hasParticipant(snapshot.id, participantId)))
      throw new RaffleAccessError(404, "Participante não encontrado");
    const history = await this.repository.getRevealedHistory(snapshot.id);
    const rounds = history.filter((round) =>
      round.winners.some((winner) => winner.id === participantId),
    );
    return { participantId, hasWon: rounds.length > 0, rounds };
  }

  async admin(code: string, token?: string) {
    return this.adminFor(await this.authorize(code, token));
  }

  private async adminFor(snapshot: RafflePublicSnapshot) {
    return { ...snapshot, ...(await this.history(snapshot.code)) };
  }
}
