import type {
  WordCloudActivity,
  WordCloudAnalytics,
  WordCloudDashboardMetrics,
  WordCloudHostState,
  WordCloudModerationStatus,
  WordCloudPublicState,
  WordCloudQuestion,
  WordCloudSessionSummary,
  WordCloudSettings,
  WordCloudVisualizationMode,
} from "@meetstack/contracts";

function getBaseUrl(): string {
  if (typeof window !== "undefined") return "";
  return "http://localhost:3002";
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getBaseUrl()}${url}`, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Erro HTTP ${res.status}`);
  }
  return res.json();
}

export function getStoredWordCloudParticipant(joinCode: string): {
  sessionId: string;
  participantId: string;
  participantToken: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(
      `meetstack_wc_p_${joinCode.toUpperCase()}`,
    );
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeWordCloudParticipant(
  joinCode: string,
  data: { sessionId: string; participantId: string; participantToken: string },
) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    `meetstack_wc_p_${joinCode.toUpperCase()}`,
    JSON.stringify(data),
  );
}

export const wordCloudApi = {
  getMetrics(): Promise<WordCloudDashboardMetrics> {
    return reqJson("/api/word-clouds/metrics");
  },

  listActivities(params?: {
    search?: string;
    status?: string;
    sortBy?: "title" | "createdAt" | "updatedAt";
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: WordCloudActivity[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.sortBy) qs.set("sortBy", params.sortBy);
    if (params?.sortOrder) qs.set("sortOrder", params.sortOrder);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const q = qs.toString();
    return reqJson(`/api/word-clouds${q ? `?${q}` : ""}`);
  },

  getActivity(activityId: string): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}`);
  },

  createActivity(input: {
    title: string;
    description?: string;
    settings?: Partial<WordCloudSettings>;
    questions?: WordCloudQuestion[];
  }): Promise<WordCloudActivity> {
    return reqJson("/api/word-clouds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },

  updateActivity(
    activityId: string,
    patch: {
      title?: string;
      description?: string;
      settings?: Partial<WordCloudSettings>;
      questions?: WordCloudQuestion[];
    },
  ): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  },

  deleteActivity(
    activityId: string,
  ): Promise<{ deleted: boolean; archivedInstead: boolean }> {
    return reqJson(`/api/word-clouds/${activityId}`, { method: "DELETE" });
  },

  duplicateActivity(activityId: string): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}/duplicate`, {
      method: "POST",
    });
  },

  publishActivity(activityId: string): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}/publish`, {
      method: "POST",
    });
  },

  archiveActivity(activityId: string): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}/archive`, {
      method: "POST",
    });
  },

  restoreActivity(activityId: string): Promise<WordCloudActivity> {
    return reqJson(`/api/word-clouds/${activityId}/restore`, {
      method: "POST",
    });
  },

  createSession(activityId: string): Promise<{
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: WordCloudHostState;
  }> {
    return reqJson(`/api/word-clouds/${activityId}/sessions`, {
      method: "POST",
    });
  },

  listSessions(activityId: string): Promise<WordCloudSessionSummary[]> {
    return reqJson(`/api/word-clouds/${activityId}/sessions`);
  },

  getHostState(
    sessionId: string,
    hostToken: string,
  ): Promise<WordCloudHostState> {
    return reqJson(`/api/word-cloud-sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  },

  sessionAction(
    sessionId: string,
    hostToken: string,
    action:
      | "open"
      | "pause"
      | "resume"
      | "close"
      | "reveal"
      | "hide"
      | "next"
      | "finish",
  ): Promise<WordCloudHostState> {
    return reqJson(`/api/word-cloud-sessions/${sessionId}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  },

  setVisualization(
    sessionId: string,
    hostToken: string,
    mode: WordCloudVisualizationMode,
  ): Promise<WordCloudHostState> {
    return reqJson(`/api/word-cloud-sessions/${sessionId}/visualization`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ mode }),
    });
  },

  moderateResponse(
    sessionId: string,
    hostToken: string,
    responseId: string,
    status: WordCloudModerationStatus,
  ): Promise<WordCloudHostState> {
    return reqJson(
      `/api/word-cloud-sessions/${sessionId}/responses/${responseId}/moderation`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ status }),
      },
    );
  },

  mergeTerms(
    sessionId: string,
    hostToken: string,
    input: { sourceNormalizedText: string; targetDisplayText: string },
  ): Promise<WordCloudHostState> {
    return reqJson(`/api/word-cloud-sessions/${sessionId}/terms/merge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify(input),
    });
  },

  getAnalytics(sessionId: string): Promise<WordCloudAnalytics> {
    return reqJson(`/api/word-cloud-sessions/${sessionId}/results`);
  },

  getPublicByCode(joinCode: string): Promise<WordCloudPublicState> {
    return reqJson(`/api/public/word-cloud-sessions/${joinCode}`);
  },

  joinByCode(
    joinCode: string,
    input: {
      displayName?: string;
      participantId?: string;
      participantToken?: string;
    },
  ): Promise<{
    sessionId: string;
    participantId: string;
    participantToken: string;
    state: WordCloudPublicState;
  }> {
    return reqJson(`/api/public/word-cloud-sessions/${joinCode}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },

  getPublicState(
    sessionId: string,
    participantId?: string,
  ): Promise<WordCloudPublicState> {
    const qs = participantId
      ? `?participantId=${encodeURIComponent(participantId)}`
      : "";
    return reqJson(`/api/public/word-cloud-sessions/${sessionId}/state${qs}`);
  },

  submitResponse(
    sessionId: string,
    input: {
      participantId: string;
      participantToken: string;
      text: string;
    },
  ): Promise<{ accepted: boolean; state: WordCloudPublicState }> {
    return reqJson(`/api/public/word-cloud-sessions/${sessionId}/responses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },
};
