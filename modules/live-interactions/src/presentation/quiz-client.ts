import type {
  QuizAnswerPayload,
  QuizDashboardMetrics,
  QuizDefinition,
  QuizHostStateV2,
  QuizPublicStateV2,
  QuizQuestionV2,
  QuizRound,
  QuizSessionAnalytics,
  QuizSessionSummary,
  QuizSettings,
  QuizStatus,
  QuizValidationIssue,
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

export function getStoredParticipantSession(joinCode: string): {
  sessionId: string;
  participantId: string;
  participantToken: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(
      `meetstack_quiz_p_${joinCode.toUpperCase()}`,
    );
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function storeHostSessionToken(sessionId: string, hostToken: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`meetstack_quiz_host_${sessionId}`, hostToken);
  } catch {
    /* ignore storage quota errors */
  }
}

export function getStoredHostSessionToken(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(`meetstack_quiz_host_${sessionId}`);
  } catch {
    return null;
  }
}

export function storeParticipantSession(
  joinCode: string,
  data: { sessionId: string; participantId: string; participantToken: string },
) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    `meetstack_quiz_p_${joinCode.toUpperCase()}`,
    JSON.stringify(data),
  );
}

export const quizApi = {
  getMetrics(): Promise<QuizDashboardMetrics> {
    return reqJson("/api/quizzes/metrics");
  },

  listQuizzes(params?: {
    search?: string;
    status?: QuizStatus | "all" | "active";
    includeArchived?: boolean;
    createdBy?: string;
    sortBy?: "title" | "createdAt" | "updatedAt";
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: QuizDefinition[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.includeArchived !== undefined) {
      qs.set("includeArchived", String(params.includeArchived));
    }
    if (params?.createdBy) qs.set("createdBy", params.createdBy);
    if (params?.sortBy) qs.set("sortBy", params.sortBy);
    if (params?.sortOrder) qs.set("sortOrder", params.sortOrder);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const qStr = qs.toString();
    return reqJson(`/api/quizzes${qStr ? `?${qStr}` : ""}`);
  },

  getQuiz(quizId: string): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}`);
  },

  createQuiz(input: {
    title: string;
    description?: string;
    settings?: Partial<QuizSettings>;
    rounds?: QuizRound[];
    questions?: QuizQuestionV2[];
  }): Promise<QuizDefinition> {
    return reqJson("/api/quizzes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },

  updateQuiz(
    quizId: string,
    patch: {
      title?: string;
      description?: string;
      settings?: Partial<QuizSettings>;
      rounds?: QuizRound[];
      questions?: QuizQuestionV2[];
      expectedVersion?: number;
    },
  ): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  },

  deleteQuiz(
    quizId: string,
  ): Promise<{ deleted: boolean; archivedInstead: boolean }> {
    return reqJson(`/api/quizzes/${quizId}`, { method: "DELETE" });
  },

  duplicateQuiz(quizId: string): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}/duplicate`, { method: "POST" });
  },

  validateQuiz(
    quizId: string,
  ): Promise<{ valid: boolean; issues: QuizValidationIssue[] }> {
    return reqJson(`/api/quizzes/${quizId}/validate`);
  },

  publishQuiz(quizId: string): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}/publish`, { method: "POST" });
  },

  archiveQuiz(quizId: string): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}/archive`, { method: "POST" });
  },

  restoreQuiz(quizId: string): Promise<QuizDefinition> {
    return reqJson(`/api/quizzes/${quizId}/restore`, { method: "POST" });
  },

  importQuiz(payload: unknown): Promise<QuizDefinition> {
    return reqJson("/api/quizzes/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    });
  },

  async createSession(quizId: string): Promise<{
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: QuizHostStateV2;
  }> {
    const created = await reqJson<{
      sessionId: string;
      joinCode: string;
      hostToken: string;
      state: QuizHostStateV2;
    }>(`/api/quizzes/${quizId}/sessions`, { method: "POST" });
    storeHostSessionToken(created.sessionId, created.hostToken);
    return created;
  },

  listQuizSessions(quizId: string): Promise<QuizSessionSummary[]> {
    return reqJson(`/api/quizzes/${quizId}/sessions`);
  },

  listSessions(params?: {
    status?: "active" | "interrupted" | "history" | "all";
    quizId?: string;
  }): Promise<QuizSessionSummary[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.quizId) qs.set("quizId", params.quizId);
    const qStr = qs.toString();
    return reqJson(`/api/quiz-sessions${qStr ? `?${qStr}` : ""}`);
  },

  async recoverSession(
    sessionId: string,
    hostToken?: string,
  ): Promise<{
    sessionId: string;
    joinCode: string;
    hostToken: string;
    state: QuizHostStateV2;
  }> {
    const token =
      hostToken ?? getStoredHostSessionToken(sessionId) ?? undefined;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const recovered = await reqJson<{
      sessionId: string;
      joinCode: string;
      hostToken: string;
      state: QuizHostStateV2;
    }>(`/api/quiz-sessions/${sessionId}/recover`, {
      method: "POST",
      headers,
    });
    if (recovered.hostToken) {
      storeHostSessionToken(recovered.sessionId, recovered.hostToken);
    }
    return recovered;
  },

  forceCloseSession(
    sessionId: string,
    mode: "finish" | "cancel" = "finish",
    hostToken?: string,
  ): Promise<QuizSessionSummary> {
    const token =
      hostToken ?? getStoredHostSessionToken(sessionId) ?? undefined;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return reqJson(`/api/quiz-sessions/${sessionId}/force-close`, {
      method: "POST",
      headers,
      body: JSON.stringify({ mode }),
    });
  },

  getHostState(sessionId: string, hostToken: string): Promise<QuizHostStateV2> {
    return reqJson(`/api/quiz-sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  },

  sessionAction(
    sessionId: string,
    hostToken: string,
    action:
      | "start"
      | "start-countdown"
      | "start-question"
      | "pause"
      | "resume"
      | "close-question"
      | "reveal-answer"
      | "leaderboard"
      | "next"
      | "finish"
      | "cancel",
  ): Promise<QuizHostStateV2> {
    return reqJson(`/api/quiz-sessions/${sessionId}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  },

  podiumAction(
    sessionId: string,
    hostToken: string,
    action:
      | "prepare"
      | "start"
      | "pause"
      | "resume"
      | "reveal-bronze"
      | "reveal-silver"
      | "reveal-champion"
      | "next"
      | "skip"
      | "replay"
      | "exit",
  ): Promise<QuizHostStateV2> {
    return reqJson(`/api/quiz-sessions/${sessionId}/podium/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  },

  setJoinLocked(
    sessionId: string,
    hostToken: string,
    locked: boolean,
  ): Promise<QuizHostStateV2> {
    return reqJson(`/api/quiz-sessions/${sessionId}/lock-join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostToken}`,
      },
      body: JSON.stringify({ locked }),
    });
  },

  removeParticipant(
    sessionId: string,
    hostToken: string,
    participantId: string,
    block = false,
  ): Promise<QuizHostStateV2> {
    return reqJson(
      `/api/quiz-sessions/${sessionId}/participants/${participantId}/remove`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify({ block }),
      },
    );
  },

  correctResponse(
    sessionId: string,
    hostToken: string,
    responseId: string,
    input: {
      isCorrect: boolean;
      applyToEquivalent?: boolean;
      reason?: string;
    },
  ): Promise<QuizHostStateV2> {
    return reqJson(
      `/api/quiz-sessions/${sessionId}/responses/${responseId}/correction`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostToken}`,
        },
        body: JSON.stringify(input),
      },
    );
  },

  getAnalytics(sessionId: string): Promise<QuizSessionAnalytics> {
    return reqJson(`/api/quiz-sessions/${sessionId}/analytics`);
  },

  getPublicByCode(joinCode: string): Promise<QuizPublicStateV2> {
    return reqJson(`/api/public/quiz-sessions/${joinCode}`);
  },

  joinByCode(
    joinCode: string,
    input: {
      displayName: string;
      participantId?: string;
      participantToken?: string;
    },
  ): Promise<{
    sessionId: string;
    participantId: string;
    participantToken: string;
    state: QuizPublicStateV2;
  }> {
    return reqJson(`/api/public/quiz-sessions/${joinCode}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },

  getPublicState(
    sessionId: string,
    participantId?: string,
    participantToken?: string,
  ): Promise<QuizPublicStateV2> {
    const qs = new URLSearchParams();
    if (participantId) qs.set("participantId", participantId);
    const qStr = qs.toString();
    const headers: Record<string, string> = {};
    if (participantToken) {
      headers.Authorization = `Bearer ${participantToken}`;
    }
    return reqJson(
      `/api/public/quiz-sessions/${sessionId}/state${qStr ? `?${qStr}` : ""}`,
      Object.keys(headers).length > 0 ? { headers } : undefined,
    );
  },

  submitAnswer(
    sessionId: string,
    input: {
      participantId: string;
      participantToken: string;
      payload: QuizAnswerPayload;
    },
  ): Promise<{
    accepted: boolean;
    duplicate?: boolean;
    state: QuizPublicStateV2;
  }> {
    return reqJson(`/api/public/quiz-sessions/${sessionId}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },
};
