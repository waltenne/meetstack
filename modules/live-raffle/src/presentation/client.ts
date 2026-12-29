import { studioFetch } from "@meetstack/ui";
import { buildResilientSocketOptions } from "@meetstack/realtime";
import { io, type Socket } from "socket.io-client";
import type {
  RaffleCreateInput,
  RafflePublicSnapshot,
  RaffleHistoryRound,
  RaffleWinner,
} from "@meetstack/contracts";

const getBaseUrl = (): string => {
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "http://localhost:3001";
};

export interface CreateSessionResult {
  id: string;
  code: string;
  hostToken: string;
}

export interface ParticipantResult {
  id: string;
  name: string;
  created: boolean;
  totalParticipants: number;
}

export interface DrawResult {
  roundNumber: number;
  drawnAt: string;
  revealAt: string;
}

export interface RevealResult {
  roundNumber: number;
  winners: RaffleWinner[];
}

export interface ParticipantOutcome {
  participantId: string;
  hasWon: boolean;
  rounds: Array<{
    roundNumber: number;
    won: boolean;
    revealedAt: string;
  }>;
}

export interface RaffleSocketCallbacks {
  onSnapshot?: (
    data: RafflePublicSnapshot & { rounds: RaffleHistoryRound[] },
  ) => void;
  onParticipantJoined?: (data: {
    count: number;
    participantName: string;
  }) => void;
  onState?: (data: {
    state: RafflePublicSnapshot["state"];
    registrationsOpen: boolean;
  }) => void;
  onCountdown?: (data: {
    roundNumber: number;
    revealAt: string;
    durationSeconds: number;
  }) => void;
  onWinners?: (data: { roundNumber: number; winners: RaffleWinner[] }) => void;
  onError?: (err: Error) => void;
}

export const raffleApi = {
  async createSession(input: RaffleCreateInput): Promise<CreateSessionResult> {
    const res = await studioFetch(`${getBaseUrl()}/api/raffle/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Falha ao criar sessão (${res.status})`);
    }
    return res.json();
  },

  async getPublicState(code: string): Promise<RafflePublicSnapshot> {
    const res = await studioFetch(`${getBaseUrl()}/api/raffle/${code}/public`);
    if (!res.ok) {
      throw new Error(`Sessão não encontrada (${res.status})`);
    }
    return res.json();
  },

  async getHistory(
    code: string,
    hostToken: string,
  ): Promise<{ rounds: RaffleHistoryRound[] }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/raffle/${code}/history`,
      {
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      throw new Error(`Falha ao obter histórico (${res.status})`);
    }
    return res.json();
  },

  async getResult(
    code: string,
    participantId: string,
  ): Promise<ParticipantOutcome> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/raffle/${code}/result?participantId=${encodeURIComponent(participantId)}`,
    );
    if (!res.ok) {
      throw new Error(`Falha ao consultar resultado (${res.status})`);
    }
    return res.json();
  },

  async registerParticipant(
    code: string,
    data: { name: string; phone?: string },
  ): Promise<ParticipantResult> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/raffle/${code}/participants`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Falha ao inscrever (${res.status})`);
    }
    return res.json();
  },

  async updateRegistration(
    code: string,
    hostToken: string,
    state: "open" | "closed",
  ): Promise<RafflePublicSnapshot> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/raffle/${code}/registration`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ state }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Falha ao atualizar inscrições (${res.status})`,
      );
    }
    return res.json();
  },

  async draw(
    code: string,
    hostToken: string,
    roundNumber: number,
    count: number,
  ): Promise<DrawResult> {
    const res = await studioFetch(`${getBaseUrl()}/api/raffle/${code}/draw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ roundNumber, count }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Falha ao sortear (${res.status})`);
    }
    return res.json();
  },

  async reveal(
    code: string,
    hostToken: string,
    roundNumber: number,
  ): Promise<RevealResult> {
    const res = await studioFetch(`${getBaseUrl()}/api/raffle/${code}/reveal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ roundNumber }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Falha ao revelar (${res.status})`);
    }
    return res.json();
  },

  connectSocket(
    code: string,
    role: "host" | "participant" | "screen",
    hostToken?: string,
    callbacks?: RaffleSocketCallbacks,
  ): Socket {
    const socket = io(
      getBaseUrl(),
      buildResilientSocketOptions({
        path: "/socket.io/",
        reconnectionDelay: 500,
        reconnectionDelayMax: 10000,
        auth: {
          code,
          role,
          ...(role === "host" && hostToken ? { hostToken } : {}),
        },
      }),
    );

    if (callbacks?.onSnapshot)
      socket.on("raffle:snapshot", callbacks.onSnapshot);
    if (callbacks?.onParticipantJoined)
      socket.on("participant:joined", callbacks.onParticipantJoined);
    if (callbacks?.onState) socket.on("raffle:state", callbacks.onState);
    if (callbacks?.onCountdown)
      socket.on("raffle:countdown", callbacks.onCountdown);
    if (callbacks?.onWinners) socket.on("raffle:winners", callbacks.onWinners);
    if (callbacks?.onError) {
      socket.on("connect_error", callbacks.onError);
      socket.on("error", callbacks.onError);
    }

    return socket;
  },
};
