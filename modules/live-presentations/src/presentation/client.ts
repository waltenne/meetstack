import { io, type Socket } from "socket.io-client";
import type {
  PresentationDeck,
  PresentationDeckCreateInput,
  PresentationDeckUpdateInput,
  PresentationPublicState,
  PresentationSessionState,
  PresentationNavInput,
  PresentationBlackoutInput,
  PresentationReactionInput,
  PresentationReleaseLinkInput,
  PresentationTimerInput,
  SlideContent,
  PresentationLink,
  PresentationPointerData,
  PresentationRemoteKeyData,
  PresentationPoll,
  PresentationShare,
  PresentationBot,
} from "@meetstack/contracts";
import { PresentationEvents } from "@meetstack/contracts";

const getBaseUrl = (): string => {
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "http://localhost:3001";
};

export interface CreatePresentationSessionResult {
  id: string;
  code: string;
  hostToken: string;
}

export interface PresentationSocketCallbacks {
  onSlideChanged?: (data: {
    currentSlideIndex: number;
    currentStepIndex: number;
    currentSlide: Omit<SlideContent, "notes">;
    nextSlideTitle?: string;
    isBlackout: boolean;
  }) => void;
  onStepChanged?: (data: {
    currentSlideIndex: number;
    currentStepIndex: number;
  }) => void;
  onBlackoutToggled?: (data: { isBlackout: boolean }) => void;
  onReactionBurst?: (data: {
    reactions: Record<string, number>;
    burst: Array<{ id: string; emoji: string }>;
  }) => void;
  onLinksUpdated?: (data: { activeLinks: PresentationLink[] }) => void;
  onTimerUpdated?: (data: {
    isTimerRunning: boolean;
    elapsedSeconds: number;
    pacingDeviationSeconds: number;
  }) => void;
  onPointer?: (data: PresentationPointerData) => void;
  onRemoteKey?: (data: PresentationRemoteKeyData) => void;
  onPollUpdated?: (data: { poll: PresentationPoll }) => void;
  onShareUpdated?: (data: { share: PresentationShare }) => void;
  onBotToggled?: (data: { bot: PresentationBot }) => void;
  onAudienceCount?: (data: { connectedAudience: number }) => void;
  onState?: (data: PresentationPublicState | PresentationSessionState) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (err: Error) => void;
}

export const presentationApi = {
  // Deck CRUD
  async createDeck(
    deck: PresentationDeckCreateInput,
  ): Promise<{ id: string; deck: PresentationDeck; hostToken: string }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/decks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(deck),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao salvar deck: ${res.statusText}`);
    }
    return res.json();
  },

  async updateDeck(
    id: string,
    deck: PresentationDeckUpdateInput,
    hostToken: string,
  ): Promise<PresentationDeck> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/decks/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify(deck),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao atualizar deck: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async getDeck(id: string, hostToken: string): Promise<PresentationDeck> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/decks/${id}`, {
      headers: { Authorization: `Bearer ${hostToken}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao obter deck: ${res.statusText}`);
    }
    return res.json();
  },

  // Sessions
  async createSession(
    deckIdOrDeck: string | PresentationDeck,
    deckHostToken?: string,
  ): Promise<CreatePresentationSessionResult> {
    let token = deckHostToken;
    let deckId: string;

    if (typeof deckIdOrDeck === "string") {
      deckId = deckIdOrDeck;
    } else {
      deckId = deckIdOrDeck.id;
      try {
        const created = await presentationApi.createDeck(deckIdOrDeck);
        deckId = created.id;
        token = created.hostToken;
      } catch {
        if (!token) token = "fallback-deck-token";
      }
    }
    if (!token) token = "fallback-deck-token";

    const res = await fetch(`${getBaseUrl()}/api/presentations/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ deckId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao iniciar sessão: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async getPublicSession(code: string): Promise<PresentationPublicState> {
    let res = await fetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/public`,
    );
    if (!res.ok) {
      res = await fetch(`${getBaseUrl()}/api/presentations/${code}/public`);
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Sessão não encontrada: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async getPublicDeck(code: string): Promise<PresentationDeck> {
    let res = await fetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/deck`,
    );
    if (!res.ok) {
      res = await fetch(`${getBaseUrl()}/api/presentations/${code}/deck`);
    }
    if (!res.ok) throw new Error("Apresentação não encontrada");
    return res.json();
  },

  async getAdminSession(
    code: string,
    hostToken: string,
  ): Promise<PresentationSessionState & { deck?: PresentationDeck }> {
    let res = await fetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/admin`,
      {
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      res = await fetch(`${getBaseUrl()}/api/presentations/${code}/admin`, {
        headers: { Authorization: `Bearer ${hostToken}` },
      });
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro de autorização do orador: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async navigate(
    code: string,
    hostToken: string,
    nav: PresentationNavInput,
  ): Promise<PresentationSessionState> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/nav`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify(nav),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao navegar: ${res.statusText}`);
    }
    return res.json();
  },

  async blackout(
    code: string,
    hostToken: string,
    blackout: PresentationBlackoutInput,
  ): Promise<PresentationSessionState> {
    const res = await fetch(
      `${getBaseUrl()}/api/presentations/${code}/blackout`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(blackout),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao alternar blackout: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async timer(
    code: string,
    hostToken: string,
    timerInput: PresentationTimerInput,
  ): Promise<PresentationSessionState> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/timer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify(timerInput),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao acionar timer: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async releaseLink(
    code: string,
    hostToken: string,
    link: PresentationReleaseLinkInput,
  ): Promise<PresentationSessionState> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/links`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify(link),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao liberar link: ${res.statusText}`);
    }
    return res.json();
  },

  async sendReaction(
    code: string,
    reaction: PresentationReactionInput,
  ): Promise<{ reactions: Record<string, number> }> {
    let res = await fetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/reactions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reaction),
      },
    );
    if (!res.ok) {
      res = await fetch(`${getBaseUrl()}/api/presentations/${code}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reaction),
      });
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao enviar reação: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async finishSession(
    code: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/end`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hostToken}` },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao encerrar sessão: ${res.statusText}`,
      );
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Poll Methods ---
  async togglePoll(
    code: string,
    open: boolean,
    hostToken: string,
  ): Promise<{ poll: PresentationPoll }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/poll/toggle`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ open }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao alterar enquete: ${res.statusText}`);
    }
    return res.json();
  },

  async votePoll(
    code: string,
    choice: "up" | "down",
    cid?: string,
  ): Promise<{ poll: PresentationPoll }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/poll/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ choice, cid }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao votar na enquete: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Screen Share & Shot ---
  async toggleShare(
    code: string,
    on: boolean,
    hostToken: string,
  ): Promise<{ share: PresentationShare }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/share`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ on }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao alternar compartilhamento de tela: ${res.statusText}`);
    }
    return res.json();
  },

  async sendShot(
    code: string,
    data: string,
    hostToken: string,
  ): Promise<{ share: PresentationShare }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/shot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ data }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao enviar screenshot do slide: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Bot ---
  async toggleBot(
    code: string,
    on: boolean,
    hostToken: string,
  ): Promise<{ bot: PresentationBot }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/bot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ on }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao alternar bot: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Metrics ---
  async getMetrics(code: string): Promise<any> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/metrics`);
    if (!res.ok) {
      throw new Error(`Erro ao obter métricas: ${res.statusText}`);
    }
    return res.json();
  },

  async resetMetrics(code: string, hostToken: string): Promise<{ ok: boolean }> {
    const res = await fetch(`${getBaseUrl()}/api/presentations/${code}/metrics/reset`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hostToken}` },
    });
    if (!res.ok) {
      throw new Error(`Erro ao zerar métricas: ${res.statusText}`);
    }
    return res.json();
  },
};

export interface PresentationSocketController {
  (): void;
  socket?: Socket;
  sendPointer?: (pointerData: PresentationPointerData) => void;
  sendRemoteKey?: (keyData: PresentationRemoteKeyData) => void;
  sendNavigate?: (nav: { slideIndex: number; stepIndex: number }) => void;
  sendBlackout?: (blackout: { isBlackout: boolean }) => void;
  sendPollToggle?: (open: boolean) => void;
  sendPollVote?: (choice: "up" | "down", cid?: string) => void;
  sendShareToggle?: (on: boolean) => void;
  sendBotToggle?: (on: boolean) => void;
}

export function connectPresentationSocket(
  sessionCode: string,
  role: "host" | "stage" | "audience",
  hostToken?: string,
  callbacks: PresentationSocketCallbacks = {},
): PresentationSocketController {
  const socket: Socket = io(`${getBaseUrl()}/presentations`, {
    auth: {
      code: sessionCode,
      role,
      ...(role === "host" ? { hostToken } : {}),
    },
    path: "/socket.io",
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 20,
    reconnectionDelay: 1000,
  });

  socket.on("connect", () => {
    callbacks.onConnect?.();
  });

  socket.on("disconnect", () => {
    callbacks.onDisconnect?.();
  });

  socket.on(PresentationEvents.SLIDE_CHANGED, (data) => {
    callbacks.onSlideChanged?.(data);
  });

  socket.on(PresentationEvents.STEP_CHANGED, (data) => {
    callbacks.onStepChanged?.(data);
  });

  socket.on(PresentationEvents.BLACKOUT_TOGGLED, (data) => {
    callbacks.onBlackoutToggled?.(data);
  });

  socket.on(PresentationEvents.REACTION_BURST, (data) => {
    callbacks.onReactionBurst?.(data);
  });

  socket.on(PresentationEvents.LINKS_UPDATED, (data) => {
    callbacks.onLinksUpdated?.(data);
  });

  socket.on(PresentationEvents.TIMER_UPDATED, (data) => {
    callbacks.onTimerUpdated?.(data);
  });

  socket.on(PresentationEvents.POLL_UPDATED, (data) => {
    callbacks.onPollUpdated?.(data);
  });

  socket.on(PresentationEvents.SHARE_UPDATED, (data) => {
    callbacks.onShareUpdated?.(data);
  });

  socket.on(PresentationEvents.BOT_TOGGLED, (data) => {
    callbacks.onBotToggled?.(data);
  });

  socket.on(PresentationEvents.AUDIENCE_COUNT, (data) => {
    callbacks.onAudienceCount?.(data);
  });

  socket.on(PresentationEvents.SNAPSHOT, (data) => {
    callbacks.onState?.(data);
  });

  socket.on(PresentationEvents.POINTER, (data) => {
    callbacks.onPointer?.(data);
  });

  socket.on(PresentationEvents.REMOTE_KEY, (data) => {
    callbacks.onRemoteKey?.(data);
  });

  socket.on("error", (err: Error) => {
    callbacks.onError?.(err);
  });
  socket.on("connect_error", (err: Error) => callbacks.onError?.(err));

  const teardown: PresentationSocketController = () => {
    socket.disconnect();
  };

  teardown.socket = socket;
  teardown.sendPointer = (pointerData: PresentationPointerData) => {
    socket.emit(PresentationEvents.POINTER, pointerData);
  };
  teardown.sendRemoteKey = (keyData: PresentationRemoteKeyData) => {
    socket.emit(PresentationEvents.REMOTE_KEY, keyData);
  };
  teardown.sendNavigate = (nav: { slideIndex: number; stepIndex: number }) => {
    socket.emit("presentation:navigate", nav);
  };
  teardown.sendBlackout = (blackout: { isBlackout: boolean }) => {
    socket.emit("presentation:blackout", blackout);
  };
  teardown.sendPollToggle = (open: boolean) => {
    socket.emit("presentation:poll_toggle", { open });
  };
  teardown.sendPollVote = (choice: "up" | "down", cid?: string) => {
    socket.emit("presentation:poll_vote", { choice, cid });
  };
  teardown.sendShareToggle = (on: boolean) => {
    socket.emit("presentation:share_toggle", { on });
  };
  teardown.sendBotToggle = (on: boolean) => {
    socket.emit("presentation:bot_toggle", { on });
  };

  return teardown;
}
