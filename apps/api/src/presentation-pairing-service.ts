import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { RedisCache } from "@meetstack/core/server";

export type PairingScope = "remote:control";

export interface IssuedPairingCode {
  pairingCode: string;
  sessionCode: string;
  scope: PairingScope;
  expiresAt: string;
  ttlSeconds: number;
}

export interface StoredPairingCode {
  sessionCode: string;
  workspaceId?: string;
  issuerId?: string;
  scope: PairingScope;
  expiresAt: number;
  createdAt: number;
}

export interface IssuedRemoteCredential {
  remoteToken: string;
  sessionCode: string;
  scope: PairingScope;
  expiresAt: string;
  ttlSeconds: number;
}

export interface StoredRemoteCredential {
  sessionCode: string;
  workspaceId?: string;
  scope: PairingScope;
  epoch: string;
  expiresAt: number;
  issuedAt: number;
}

export interface PairingServiceOptions {
  defaultPairingTtlSeconds?: number;
  defaultRemoteTtlSeconds?: number;
  now?: () => number;
}

const PAIR_KEY = (sessionCode: string, codeHash: string) =>
  `meetstack:pair:${encodeURIComponent(sessionCode)}:${codeHash}`;
const REMOTE_KEY = (sessionCode: string, tokenHash: string) =>
  `meetstack:remote:${encodeURIComponent(sessionCode)}:${tokenHash}`;
const EPOCH_KEY = (sessionCode: string) =>
  `meetstack:remote-epoch:${encodeURIComponent(sessionCode)}`;

const sha256Hex = (value: string) =>
  createHash("sha256").update(value).digest("hex");

function normalizePairingCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export class PresentationPairingService {
  private readonly defaultPairingTtlSeconds: number;
  private readonly defaultRemoteTtlSeconds: number;
  private readonly now: () => number;

  constructor(
    private readonly cache: Pick<
      RedisCache,
      "get" | "set" | "del" | "consumeOnce"
    >,
    options: PairingServiceOptions = {},
  ) {
    this.defaultPairingTtlSeconds = options.defaultPairingTtlSeconds ?? 120;
    this.defaultRemoteTtlSeconds = options.defaultRemoteTtlSeconds ?? 14_400;
    this.now = options.now ?? Date.now;
  }

  private async getOrCreateEpoch(sessionCode: string): Promise<string> {
    const key = EPOCH_KEY(sessionCode);
    const existing = await this.cache.get<string>(key);
    if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
    const epoch = randomBytes(16).toString("hex");
    await this.cache.set(key, epoch, this.defaultRemoteTtlSeconds + 3600);
    return epoch;
  }

  async issuePairingCode(input: {
    sessionCode: string;
    workspaceId?: string;
    issuerId?: string;
    ttlSeconds?: number;
  }): Promise<IssuedPairingCode> {
    const ttlSeconds = Math.min(
      Math.max(
        Math.trunc(input.ttlSeconds ?? this.defaultPairingTtlSeconds),
        30,
      ),
      600,
    );
    const pairingCode = randomBytes(6).toString("hex").toUpperCase();
    const codeHash = sha256Hex(pairingCode);
    const now = this.now();
    const expiresAt = now + ttlSeconds * 1000;
    const record: StoredPairingCode = {
      sessionCode: input.sessionCode,
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      ...(input.issuerId ? { issuerId: input.issuerId } : {}),
      scope: "remote:control",
      expiresAt,
      createdAt: now,
    };
    await this.cache.set(
      PAIR_KEY(input.sessionCode, codeHash),
      record,
      ttlSeconds,
    );
    return {
      pairingCode,
      sessionCode: input.sessionCode,
      scope: "remote:control",
      expiresAt: new Date(expiresAt).toISOString(),
      ttlSeconds,
    };
  }

  /**
   * Atomically consumes a single-use pairing code and issues a scoped,
   * expiring, revocable remote credential bound strictly to `sessionCode`.
   */
  async exchangePairingCode(input: {
    sessionCode: string;
    pairingCode: string;
  }): Promise<IssuedRemoteCredential | null> {
    const normalized = normalizePairingCode(input.pairingCode);
    if (!/^[A-F0-9]{8,32}$/.test(normalized)) return null;
    const codeHash = sha256Hex(normalized);
    const record = await this.cache.consumeOnce<StoredPairingCode>(
      PAIR_KEY(input.sessionCode, codeHash),
    );
    if (!record) return null;
    const now = this.now();
    if (record.sessionCode !== input.sessionCode) return null;
    if (record.expiresAt <= now) return null;
    if (record.scope !== "remote:control") return null;

    const epoch = await this.getOrCreateEpoch(input.sessionCode);
    const remoteToken = randomBytes(32).toString("hex");
    const tokenHash = sha256Hex(remoteToken);
    const ttlSeconds = this.defaultRemoteTtlSeconds;
    const expiresAt = now + ttlSeconds * 1000;
    const stored: StoredRemoteCredential = {
      sessionCode: input.sessionCode,
      ...(record.workspaceId ? { workspaceId: record.workspaceId } : {}),
      scope: "remote:control",
      epoch,
      expiresAt,
      issuedAt: now,
    };
    await this.cache.set(
      REMOTE_KEY(input.sessionCode, tokenHash),
      stored,
      ttlSeconds,
    );
    return {
      remoteToken,
      sessionCode: input.sessionCode,
      scope: "remote:control",
      expiresAt: new Date(expiresAt).toISOString(),
      ttlSeconds,
    };
  }

  async verifyRemoteToken(
    sessionCode: string,
    token?: string,
  ): Promise<StoredRemoteCredential | null> {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const tokenHash = sha256Hex(token);
    const stored = await this.cache.get<StoredRemoteCredential>(
      REMOTE_KEY(sessionCode, tokenHash),
    );
    if (!stored) return null;
    if (stored.sessionCode !== sessionCode) return null;
    if (stored.scope !== "remote:control") return null;
    if (stored.expiresAt <= this.now()) return null;
    const currentEpoch = await this.cache.get<string>(EPOCH_KEY(sessionCode));
    if (
      !currentEpoch ||
      !safeEqualHex(sha256Hex(stored.epoch), sha256Hex(currentEpoch))
    )
      return null;
    return stored;
  }

  async revokeAllForSession(sessionCode: string): Promise<void> {
    const newEpoch = randomBytes(16).toString("hex");
    await this.cache.set(
      EPOCH_KEY(sessionCode),
      newEpoch,
      this.defaultRemoteTtlSeconds + 3600,
    );
  }

  async revokeToken(sessionCode: string, token: string): Promise<void> {
    if (!/^[a-f0-9]{64}$/.test(token)) return;
    await this.cache.del(REMOTE_KEY(sessionCode, sha256Hex(token)));
  }
}
