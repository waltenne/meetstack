import { studioFetch } from "@meetstack/ui";
import { buildResilientSocketOptions } from "@meetstack/realtime";
import { io, type Socket } from "socket.io-client";
import type {
  PresentationModuleSettings,
  PresentationPlaybackCommand,
  PresentationRuntimeCommand,
  PresentationRuntimeReply,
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
  PresentationQuestion,
  PresentationPublicQuestion,
  PresentationQaRound,
  PresentationQaOpenInput,
  PresentationQaSubmissionsInput,
  PresentationQaSubmitQuestionInput,
  PresentationQaReactInput,
  PresentationQaVisibilityInput,
  BackgroundJob,
  BackgroundJobAcceptedResponse,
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
  onRuntimeCommand?: (
    command: PresentationRuntimeCommand,
  ) => Promise<PresentationRuntimeReply>;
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
  onQaUpdated?: (data: {
    qa: PresentationQaRound;
    questions?: PresentationQuestion[];
    publicQuestions?: PresentationPublicQuestion[];
  }) => void;
  onQaReaction?: (data: {
    questionId: string;
    emoji: string;
    reactions: Record<string, number>;
    burst?: Array<{ id: string; emoji: string }>;
  }) => void;
  onState?: (data: PresentationPublicState | PresentationSessionState) => void;
  onSessionEnded?: (data: { code: string; endedAt: string }) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (err: Error) => void;
}

export const presentationApi = {
  async playback(
    code: string,
    token: string,
    command: PresentationPlaybackCommand,
  ): Promise<PresentationSessionState> {
    const response = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/playback`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(command),
      },
    );
    if (!response.ok)
      throw new Error(
        (await response.json()).message || "Playback command failed",
      );
    return response.json();
  },
  // Deck CRUD & Import
  async getSourceSettings(): Promise<PresentationModuleSettings> {
    const res = await studioFetch(`${getBaseUrl()}/api/presentations/sources`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Failed to load presentation sources");
    const { settings } = await res.json();
    return settings;
  },

  async importExternal(data: {
    url: string;
    title?: string;
    mode?: "auto" | "slides" | "embed";
  }): Promise<{ id: string; deck: PresentationDeck; hostToken: string }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/import/external`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message ||
          err.error ||
          `Erro ao importar apresentação externa: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async importFile(
    file: File,
    title: string,
  ): Promise<{ id: string; deck: PresentationDeck; hostToken: string }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/import?title=${encodeURIComponent(title)}`,
      {
        method: "POST",
        headers: {
          "Content-Type":
            file.type ||
            (file.name.endsWith(".pptx")
              ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
              : file.name.endsWith(".md") || file.name.endsWith(".markdown")
                ? "text/markdown"
                : "application/pdf"),
        },
        body: file,
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao converter documento: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async importFileAsync(
    file: File,
    title: string,
    idempotencyKey?: string,
  ): Promise<BackgroundJobAcceptedResponse> {
    const headers: Record<string, string> = {
      "Content-Type":
        file.type ||
        (file.name.endsWith(".pptx")
          ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
          : "application/pdf"),
      Prefer: "respond-async",
    };
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/import?title=${encodeURIComponent(title)}&async=true`,
      {
        method: "POST",
        headers,
        body: file,
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao enfileirar conversão: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async listJobs(options?: {
    status?: string;
    type?: string;
    limit?: number;
  }): Promise<{ jobs: BackgroundJob[] }> {
    const params = new URLSearchParams();
    if (options?.status) params.set("status", options.status);
    if (options?.type) params.set("type", options.type);
    if (options?.limit) params.set("limit", String(options.limit));
    const qs = params.toString();
    const res = await studioFetch(
      `${getBaseUrl()}/api/jobs${qs ? `?${qs}` : ""}`,
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Falha ao listar jobs");
    }
    return res.json();
  },

  async getJob(jobId: string): Promise<BackgroundJob> {
    const res = await studioFetch(`${getBaseUrl()}/api/jobs/${jobId}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Falha ao consultar status do job");
    }
    return res.json();
  },

  async cancelJob(jobId: string): Promise<BackgroundJob> {
    const res = await studioFetch(`${getBaseUrl()}/api/jobs/${jobId}/cancel`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Falha ao cancelar job");
    }
    return res.json();
  },

  async retryJob(jobId: string): Promise<BackgroundJob> {
    const res = await studioFetch(`${getBaseUrl()}/api/jobs/${jobId}/retry`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Falha ao reexecutar job");
    }
    return res.json();
  },

  async importSlidevBundle(
    file: File,
    title?: string,
  ): Promise<{
    deck: PresentationDeck;
    slidev: {
      slidevVersion: string;
      hasBridge: boolean;
      slideCount: number;
      titleSource?: string;
    };
  }> {
    const params = new URLSearchParams();
    if (title && title.trim()) params.set("title", title.trim());
    if (file.name) params.set("filename", file.name);
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/import/slidev?${params.toString()}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/zip",
        },
        body: file,
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao importar pacote Slidev: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async createDeck(
    deck: PresentationDeckCreateInput,
  ): Promise<{ id: string; deck: PresentationDeck; hostToken: string }> {
    const res = await studioFetch(`${getBaseUrl()}/api/presentations/decks`, {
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
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/decks/${id}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(deck),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao atualizar deck: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async getDeck(id: string, hostToken: string): Promise<PresentationDeck> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/decks/${id}`,
      {
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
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

    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/sessions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ deckId }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao iniciar sessão: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async getPublicSession(code: string): Promise<PresentationPublicState> {
    let res = await studioFetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/public`,
    );
    if (!res.ok) {
      res = await studioFetch(
        `${getBaseUrl()}/api/presentations/${code}/public`,
      );
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error = new Error(
        err.message || `Sessão não encontrada: ${res.statusText}`,
      ) as Error & { status?: number };
      error.status = res.status;
      throw error;
    }
    return res.json();
  },

  async getPublicDeck(
    code: string,
    hostToken?: string,
  ): Promise<PresentationDeck> {
    const headers: Record<string, string> = {};
    if (hostToken) {
      headers.Authorization = `Bearer ${hostToken}`;
    }
    let res = await studioFetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/deck`,
      { headers },
    );
    if (!res.ok) {
      res = await studioFetch(
        `${getBaseUrl()}/api/presentations/${code}/deck`,
        {
          headers,
        },
      );
    }
    if (!res.ok) throw new Error("Apresentação não encontrada");
    return res.json();
  },

  async getAdminSession(
    code: string,
    hostToken: string,
  ): Promise<PresentationSessionState & { deck?: PresentationDeck }> {
    let res = await studioFetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/admin`,
      {
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      res = await studioFetch(
        `${getBaseUrl()}/api/presentations/${code}/admin`,
        {
          headers: { Authorization: `Bearer ${hostToken}` },
        },
      );
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error = new Error(
        err.message || `Erro de autorização do orador: ${res.statusText}`,
      ) as Error & { status?: number };
      error.status = res.status;
      throw error;
    }
    return res.json();
  },

  async navigate(
    code: string,
    hostToken: string,
    nav: PresentationNavInput,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/nav`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(nav),
      },
    );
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
    const res = await studioFetch(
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
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/timer`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(timerInput),
      },
    );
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
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/links`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(link),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao liberar link: ${res.statusText}`);
    }
    return res.json();
  },

  async addLink(
    code: string,
    hostToken: string,
    link: { title: string; url: string },
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/links`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(link),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao adicionar link: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async syncLinks(
    code: string,
    hostToken: string,
    links: PresentationLink[],
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/links`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ action: "sync", links }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao sincronizar links: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async updateLink(
    code: string,
    hostToken: string,
    linkId: string,
    link: { title: string; url: string },
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/links`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ action: "update", linkId, ...link }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao atualizar link: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async deleteLink(
    code: string,
    hostToken: string,
    linkId: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/links`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ action: "delete", linkId }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao excluir link: ${res.statusText}`);
    }
    return res.json();
  },

  async sendReaction(
    code: string,
    reaction: PresentationReactionInput,
  ): Promise<{ reactions: Record<string, number> }> {
    let res = await studioFetch(
      `${getBaseUrl()}/api/presentations/sessions/${code}/reactions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reaction),
      },
    );
    if (!res.ok) {
      res = await studioFetch(
        `${getBaseUrl()}/api/presentations/${code}/reactions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reaction),
        },
      );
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
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/end`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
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
    hostToken?: string,
  ): Promise<{ poll: PresentationPoll }> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (hostToken && hostToken !== "undefined" && hostToken !== "null") {
      headers.Authorization = `Bearer ${hostToken}`;
    }
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/poll/toggle`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ open }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao alterar enquete: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async issuePollVoter(code: string): Promise<{ voterId: string }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/poll/voter`,
      { method: "POST" },
    );
    if (!res.ok)
      throw new Error(`Erro ao entrar na enquete: ${res.statusText}`);
    return res.json();
  },

  async votePoll(
    code: string,
    choice: "up" | "down",
    cid?: string,
  ): Promise<{ poll: PresentationPoll }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/poll/vote`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ choice, cid }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao votar na enquete: ${res.statusText}`,
      );
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Screen Share & Shot ---
  async toggleShare(
    code: string,
    on: boolean,
    hostToken: string,
  ): Promise<{ share: PresentationShare }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/share`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ on }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message ||
          `Erro ao alternar compartilhamento de tela: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async sendShot(
    code: string,
    data: string,
    hostToken: string,
  ): Promise<{ share: PresentationShare }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/shot`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ data }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao enviar screenshot do slide: ${res.statusText}`,
      );
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Bot ---
  async toggleBot(
    code: string,
    on: boolean,
    hostToken: string,
  ): Promise<{ bot: PresentationBot }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/bot`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ on }),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Erro ao alternar bot: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Talk in Loop Parity: Metrics ---
  async getMetrics(code: string): Promise<any> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/metrics`,
    );
    if (!res.ok) {
      throw new Error(`Erro ao obter métricas: ${res.statusText}`);
    }
    return res.json();
  },

  async resetMetrics(
    code: string,
    hostToken: string,
  ): Promise<{ ok: boolean }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/metrics/reset`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      throw new Error(`Erro ao zerar métricas: ${res.statusText}`);
    }
    return res.json();
  },

  // --- Live Q&A (Perguntas ao Vivo) API ---
  async openQa(
    code: string,
    hostToken: string,
    input: PresentationQaOpenInput,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/open`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao abrir perguntas: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async toggleQaSubmissions(
    code: string,
    hostToken: string,
    input: PresentationQaSubmissionsInput,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/submissions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao alterar envios: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async submitQuestion(
    code: string,
    input: PresentationQaSubmitQuestionInput,
  ): Promise<PresentationPublicState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/questions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao enviar pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async publishQuestion(
    code: string,
    questionId: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/questions/${questionId}/publish`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao publicar pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async highlightQuestion(
    code: string,
    questionId: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/questions/${questionId}/highlight`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao destacar pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async answerQuestion(
    code: string,
    questionId: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/questions/${questionId}/answer`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao responder pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async dismissQuestion(
    code: string,
    questionId: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/questions/${questionId}/dismiss`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao descartar pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async setQaVisibility(
    code: string,
    hostToken: string,
    input: PresentationQaVisibilityInput,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/visibility`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro de visibilidade do telão: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async reactQa(
    code: string,
    input: PresentationQaReactInput,
  ): Promise<{
    questionId: string;
    emoji: string;
    reactions: Record<string, number>;
  }> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/react`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao reagir à pergunta: ${res.statusText}`,
      );
    }
    return res.json();
  },

  async closeQa(
    code: string,
    hostToken: string,
  ): Promise<PresentationSessionState> {
    const res = await studioFetch(
      `${getBaseUrl()}/api/presentations/${code}/qa/close`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${hostToken}` },
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err.message || `Erro ao encerrar rodada: ${res.statusText}`,
      );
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
  /** Claims the confirmed playback runtime (Slidev decks, host role only). */
  sendRuntimeRegister?: () => Promise<{
    state?: PresentationSessionState;
    error?: string;
  }>;
  sendBlackout?: (blackout: { isBlackout: boolean }) => void;
  sendPollToggle?: (open: boolean) => void;
  sendPollVote?: (choice: "up" | "down", cid?: string) => void;
  sendShareToggle?: (on: boolean) => void;
  sendBotToggle?: (on: boolean) => void;
  sendQaOpen?: (input: PresentationQaOpenInput) => void;
  sendQaSubmissions?: (input: PresentationQaSubmissionsInput) => void;
  sendQaQuestion?: (input: PresentationQaSubmitQuestionInput) => void;
  sendQaAction?: (
    action: "publish" | "highlight" | "answer" | "dismiss",
    questionId: string,
  ) => void;
  sendQaVisibility?: (showOnStage: boolean) => void;
  sendQaReact?: (input: PresentationQaReactInput) => void;
}

export function connectPresentationSocket(
  sessionCode: string,
  role: "host" | "stage" | "audience",
  hostToken?: string,
  callbacks: PresentationSocketCallbacks = {},
): PresentationSocketController {
  const socket: Socket = io(
    `${getBaseUrl()}/presentations`,
    buildResilientSocketOptions({
      path: "/socket.io",
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      auth: {
        code: sessionCode,
        role,
        ...(role === "host" ? { hostToken } : {}),
      },
    }),
  );

  socket.on(
    "presentation:runtime_command",
    async (
      command: PresentationRuntimeCommand,
      ack: (reply: PresentationRuntimeReply) => void,
    ) => {
      if (typeof ack !== "function") return;
      try {
        if (role !== "host" || !callbacks.onRuntimeCommand)
          throw new Error("Playback runtime unavailable");
        ack(await callbacks.onRuntimeCommand(command));
      } catch (error) {
        ack({
          error: error instanceof Error ? error.message : "Playback failed",
        });
      }
    },
  );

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

  socket.on(PresentationEvents.QA_UPDATED, (data) => {
    callbacks.onQaUpdated?.(data);
  });

  socket.on(PresentationEvents.QA_REACTION, (data) => {
    callbacks.onQaReaction?.(data);
  });

  socket.on(PresentationEvents.SNAPSHOT, (data) => {
    callbacks.onState?.(data);
  });

  socket.on(PresentationEvents.ENDED, (data) => {
    callbacks.onSessionEnded?.(data);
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
  teardown.sendRuntimeRegister = () =>
    new Promise((resolve) => {
      socket
        .timeout(8000)
        .emit(
          "presentation:runtime_register",
          { bridgeVersion: "1.1.0" },
          (
            err: Error | null,
            reply: { state?: PresentationSessionState; error?: string },
          ) => {
            if (err) resolve({ error: err.message });
            else resolve(reply ?? { error: "Runtime register sem resposta" });
          },
        );
    });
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
  teardown.sendQaOpen = (input: PresentationQaOpenInput) => {
    socket.emit("presentation:qa_open", input);
  };
  teardown.sendQaSubmissions = (input: PresentationQaSubmissionsInput) => {
    socket.emit("presentation:qa_submissions", input);
  };
  teardown.sendQaQuestion = (input: PresentationQaSubmitQuestionInput) => {
    socket.emit("presentation:qa_question", input);
  };
  teardown.sendQaAction = (
    action: "publish" | "highlight" | "answer" | "dismiss",
    questionId: string,
  ) => {
    socket.emit("presentation:qa_action", { action, questionId });
  };
  teardown.sendQaVisibility = (showOnStage: boolean) => {
    socket.emit("presentation:qa_visibility", { showOnStage });
  };
  teardown.sendQaReact = (input: PresentationQaReactInput) => {
    socket.emit("presentation:qa_react", input);
  };

  return teardown;
}
