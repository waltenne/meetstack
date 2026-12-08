import type {
  InteractionPublicState,
  QuizActivity,
} from "@meetstack/contracts";

function getBaseUrl(): string {
  if (typeof window !== "undefined") return "";
  return "http://localhost:3002";
}

export function getOrCreateParticipantId(): string {
  if (typeof window === "undefined") return "server-participant";
  const key = "meetstack_interaction_participant_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export const interactionApi = {
  async createRoom(input: {
    title: string;
    quiz: QuizActivity;
    presentationCode?: string;
  }): Promise<{
    code: string;
    hostToken: string;
    state: InteractionPublicState;
  }> {
    const res = await fetch(`${getBaseUrl()}/api/interactions/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erro ao criar sala de interação");
    }
    return res.json();
  },

  async getState(
    code: string,
    participantId?: string,
  ): Promise<InteractionPublicState> {
    const qs = participantId
      ? `?participantId=${encodeURIComponent(participantId)}`
      : "";
    const res = await fetch(
      `${getBaseUrl()}/api/interactions/rooms/${code}/state${qs}`,
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Sala não encontrada");
    }
    return res.json();
  },

  async join(
    code: string,
    input: { participantId: string; name: string },
  ): Promise<InteractionPublicState> {
    const res = await fetch(
      `${getBaseUrl()}/api/interactions/rooms/${code}/join`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erro ao entrar na sala");
    }
    return res.json();
  },

  async submitAnswer(
    code: string,
    input: { participantId: string; selectedIndex: number },
  ): Promise<{
    accepted: boolean;
    duplicate?: boolean;
    state: InteractionPublicState;
  }> {
    const res = await fetch(
      `${getBaseUrl()}/api/interactions/rooms/${code}/answer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erro ao enviar resposta");
    }
    return res.json();
  },

  async hostAction(
    code: string,
    hostToken: string,
    action: "open" | "close" | "reveal" | "leaderboard" | "next",
  ): Promise<InteractionPublicState> {
    const res = await fetch(
      `${getBaseUrl()}/api/interactions/rooms/${code}/${action}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro na ação ${action}`);
    }
    return res.json();
  },
};
