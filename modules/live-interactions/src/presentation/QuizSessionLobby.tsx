import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  ExternalLink,
  Lock,
  Play,
  Share2,
  Trash2,
  Unlock,
  Users,
  XCircle,
} from "lucide-react";
import { SessionQRCode } from "@meetstack/ui";
import { usePublicOrigin } from "./usePublicOrigin.js";
import type {
  QuizHostStateV2,
  QuizParticipantSummary,
} from "@meetstack/contracts";
import { quizApi } from "./quiz-client.js";

export interface QuizSessionLobbyProps {
  sessionId: string;
  hostToken: string;
  onStarted: () => void;
  onBack: () => void;
}

export function QuizSessionLobby({
  sessionId,
  hostToken,
  onStarted,
  onBack,
}: QuizSessionLobbyProps) {
  const { t } = useTranslation(["quiz", "common"]);
  const [state, setState] = useState<QuizHostStateV2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<
    "link" | "invite" | "code" | null
  >(null);

  const fetchState = useCallback(async () => {
    try {
      const next = await quizApi.getHostState(sessionId, hostToken);
      setState(next);
      setError(null);
      if (
        next.status !== "CREATED" &&
        next.status !== "LOBBY" &&
        next.status !== "CANCELLED" &&
        next.status !== "FINISHED"
      ) {
        onStarted();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:lobby.loadError", "Erro ao carregar lobby da sessão."),
      );
    }
  }, [sessionId, hostToken, onStarted]);

  useEffect(() => {
    void fetchState();
    const timer = window.setInterval(() => {
      void fetchState();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [fetchState]);

  const publicOrigin = usePublicOrigin();

  const joinOrigin = publicOrigin ? `${publicOrigin}/interactions` : "";

  const joinUrl =
    state && publicOrigin
      ? `${publicOrigin}/interactions/session/${state.joinCode}`
      : "";

  const stageUrl =
    state && typeof window !== "undefined"
      ? `${window.location.origin}/interactions/stage/${state.joinCode}`
      : "";

  const handleCopy = async (type: "link" | "invite" | "code") => {
    if (!state) return;
    let text = joinUrl;
    if (type === "code") {
      text = state.joinCode;
    } else if (type === "invite") {
      text = t(
        "quiz:lobby.inviteText",
        'Participe do quiz "{{title}}" no MeetStack!\nAcesse: {{url}}\nCódigo: {{code}}',
        { title: state.quizTitle, url: joinUrl, code: state.joinCode },
      );
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setError(
        t(
          "quiz:lobby.copyError",
          "Não foi possível copiar para a área de transferência.",
        ),
      );
    }
  };

  const handleToggleLock = async () => {
    if (!state) return;
    setBusyAction("lock");
    try {
      const next = await quizApi.setJoinLocked(
        sessionId,
        hostToken,
        !state.joinLocked,
      );
      setState(next);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:lobby.lockError", "Erro ao alterar bloqueio."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveParticipant = async (
    participant: QuizParticipantSummary,
    block: boolean,
  ) => {
    setBusyAction(`${block ? "block" : "remove"}-${participant.id}`);
    try {
      const next = await quizApi.removeParticipant(
        sessionId,
        hostToken,
        participant.id,
        block,
      );
      setState(next);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:lobby.removeError", "Erro ao remover participante."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartQuiz = async () => {
    setBusyAction("start");
    try {
      await quizApi.sessionAction(sessionId, hostToken, "start");
      onStarted();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:lobby.startError", "Erro ao iniciar o quiz."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelSession = async () => {
    setBusyAction("cancel");
    try {
      await quizApi.sessionAction(sessionId, hostToken, "cancel");
      onBack();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:lobby.cancelError", "Erro ao encerrar a sessão."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (!state) {
    return (
      <div className="min-h-[420px] flex flex-col items-center justify-center p-8 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin mb-3" />
        <p className="text-sm text-muted-foreground">
          {error ?? t("quiz:lobby.loading", "Carregando lobby da sessão...")}
        </p>
        {error && (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("quiz:actions.back", "Voltar")}
          </button>
        )}
      </div>
    );
  }

  const activeParticipants = state.participants.filter(
    (p) => p.status === "connected" || p.status === "disconnected",
  );

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("quiz:actions.back", "Voltar")}
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-foreground">
                {state.quizTitle}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/15 text-primary">
                {t("quiz:breadcrumbs.lobby", "Lobby")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                "quiz:lobby.waitingParticipantsSubtitle",
                "{{count}} perguntas • Aguardando participantes entrarem",
                { count: state.totalScorableQuestions },
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={stageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-card text-foreground text-sm font-medium hover:bg-muted transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            {t("quiz:lobby.openStage", "Abrir Telão (Stage)")}
          </a>

          <button
            type="button"
            onClick={() => void handleToggleLock()}
            disabled={busyAction === "lock"}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors disabled:opacity-50 ${
              state.joinLocked
                ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            {state.joinLocked ? (
              <>
                <Unlock className="w-4 h-4" />
                {t("quiz:lobby.unlockJoin", "Desbloquear entrada")}
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                {t("quiz:lobby.lockJoin", "Bloquear entrada")}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleCancelSession()}
            disabled={busyAction === "cancel"}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-sm font-medium hover:bg-destructive/20 transition-colors disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            {t("quiz:lobby.endSession", "Encerrar sessão")}
          </button>

          <button
            type="button"
            onClick={() => void handleStartQuiz()}
            disabled={busyAction === "start"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {busyAction === "start"
              ? t("quiz:lobby.starting", "Iniciando...")
              : t("quiz:lobby.startQuiz", "Iniciar Quiz")}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-sm"
        >
          {error}
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Join Code & QR Code */}
        <section className="lg:col-span-5 p-5 rounded-xl bg-card border border-border flex flex-col items-center text-center space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("quiz:lobby.joinCode", "Código de entrada")}
            </span>
            <div className="flex items-center justify-center gap-2">
              <span className="text-3xl sm:text-4xl font-bold tracking-widest text-foreground tabular-nums">
                {state.joinCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy("code")}
                aria-label={t(
                  "quiz:lobby.copyJoinCodeAria",
                  "Copiar código de entrada",
                )}
                className="p-2 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                {copiedType === "code" ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <SessionQRCode
            sessionCode={state.joinCode}
            customUrl={joinOrigin}
            size="md"
            showCode={false}
            showCopy={false}
            showStatus={false}
            className="bg-background"
          />

          <div className="w-full space-y-2.5">
            <p className="text-xs text-muted-foreground break-all px-2.5 py-1.5 rounded-lg bg-background border border-border">
              {joinUrl}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy("link")}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs font-medium hover:bg-muted transition-colors"
              >
                {copiedType === "link" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedType === "link"
                  ? t("quiz:lobby.linkCopied", "Link copiado")
                  : t("quiz:lobby.copyLink", "Copiar link")}
              </button>
              <button
                type="button"
                onClick={() => void handleCopy("invite")}
                className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs font-medium hover:bg-muted transition-colors"
              >
                {copiedType === "invite" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                {copiedType === "invite"
                  ? t("quiz:lobby.inviteCopied", "Convite copiado")
                  : t("quiz:lobby.copyInvite", "Copiar convite")}
              </button>
            </div>
          </div>

          {state.settings.instructions && (
            <div className="w-full p-3 rounded-lg bg-muted/60 border border-border text-left">
              <p className="text-xs font-medium text-foreground mb-1">
                {t(
                  "quiz:lobby.participantInstructions",
                  "Instruções para participantes",
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {state.settings.instructions}
              </p>
            </div>
          )}
        </section>

        {/* Right: Connected Participants */}
        <section className="lg:col-span-7 p-6 rounded-xl bg-card border border-border flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                {t(
                  "quiz:lobby.participantsCount",
                  "Participantes ({{count}})",
                  { count: activeParticipants.length },
                )}
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">
              {t("quiz:lobby.onlineNow", "{{count}} online agora", {
                count: state.connectedCount,
              })}
            </span>
          </div>

          {activeParticipants.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-14 text-center">
              <Users className="w-10 h-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm font-medium text-foreground">
                {t(
                  "quiz:lobby.noParticipantsYet",
                  "Nenhum participante conectado ainda",
                )}
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                {t(
                  "quiz:lobby.shareQrPrefix",
                  "Compartilhe o QR Code ou o código",
                )}{" "}
                <strong className="text-foreground">{state.joinCode}</strong>{" "}
                {t(
                  "quiz:lobby.shareQrSuffix",
                  "para que o público entre na sala.",
                )}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border overflow-y-auto max-h-[460px] mt-2">
              {activeParticipants.map((participant) => {
                const isRemoving = busyAction === `remove-${participant.id}`;
                const isBlocking = busyAction === `block-${participant.id}`;
                return (
                  <li
                    key={participant.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          participant.status === "connected"
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/40"
                        }`}
                        title={
                          participant.status === "connected"
                            ? t("quiz:lobby.connected", "Conectado")
                            : t("quiz:lobby.disconnected", "Desconectado")
                        }
                      />
                      <span className="text-sm font-medium text-foreground truncate">
                        {participant.displayName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveParticipant(participant, false)
                        }
                        disabled={isRemoving || isBlocking}
                        title={t(
                          "quiz:lobby.removeParticipant",
                          "Remover participante",
                        )}
                        aria-label={t(
                          "quiz:lobby.removeParticipantAria",
                          "Remover {{name}}",
                          { name: participant.displayName },
                        )}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t("quiz:lobby.remove", "Remover")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveParticipant(participant, true)
                        }
                        disabled={isRemoving || isBlocking}
                        title={t(
                          "quiz:lobby.blockParticipant",
                          "Bloquear participante",
                        )}
                        aria-label={t(
                          "quiz:lobby.blockParticipantAria",
                          "Bloquear {{name}}",
                          { name: participant.displayName },
                        )}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-destructive/30 bg-destructive/10 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {t("quiz:lobby.block", "Bloquear")}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
