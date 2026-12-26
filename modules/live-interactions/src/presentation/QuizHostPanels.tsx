import type {
  QuizHostStateV2,
  QuizTypedAnswerGroup,
} from "@meetstack/contracts";
import { Button, EmptyState } from "@meetstack/ui";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Minus,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { ParticipantActions } from "./ParticipantActions.js";
export type RightTab = "participants" | "leaderboard" | "grading" | "events";

export function QuizHostPanels({
  state,
  activeTab,
  setActiveTab,
  activeParticipants,
  handleRemoveParticipant,
  busyAction,
  handleCorrectGroup,
}: {
  state: QuizHostStateV2;
  activeTab: RightTab;
  setActiveTab: React.Dispatch<React.SetStateAction<RightTab>>;
  activeParticipants: QuizHostStateV2["participants"];
  handleRemoveParticipant: (
    participantId: string,
    block: boolean,
  ) => Promise<void>;
  busyAction: string | null;
  handleCorrectGroup: (
    group: QuizTypedAnswerGroup,
    isCorrect: boolean,
  ) => Promise<void>;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <aside className="lg:col-span-4 min-h-0 min-w-0 rounded-xl bg-card border border-border flex flex-col overflow-hidden">
      <div
        role="tablist"
        aria-label={t(
          "quiz:controlRoom.operationalPanelsAria",
          "Painéis operacionais",
        )}
        className="grid grid-cols-4 border-b border-border bg-muted/40"
      >
        {(
          [
            {
              id: "participants",
              label: t("quiz:controlRoom.tabParticipants", "Particip."),
              icon: Users,
            },
            {
              id: "leaderboard",
              label: t("quiz:controlRoom.tabLeaderboard", "Placar"),
              icon: Trophy,
            },
            {
              id: "grading",
              label:
                state.typedAnswerGroups.length > 0
                  ? t(
                      "quiz:controlRoom.tabGradingCount",
                      "Correção ({{count}})",
                      { count: state.typedAnswerGroups.length },
                    )
                  : t("quiz:controlRoom.tabGrading", "Correção"),
              icon: CheckCircle2,
            },
            {
              id: "events",
              label: t("quiz:controlRoom.tabEvents", "Eventos"),
              icon: Activity,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <Button
              variant="ghost"
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`h-auto py-2.5 px-2 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 ${
                selected
                  ? "border-primary text-foreground bg-card"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </Button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "participants" && (
          <ul className="divide-y divide-border">
            {activeParticipants.length === 0 ? (
              <li>
                <EmptyState
                  className="border-0 bg-transparent p-4"
                  title={t(
                    "quiz:controlRoom.noParticipantsConnected",
                    "Nenhum participante conectado.",
                  )}
                />
              </li>
            ) : (
              activeParticipants.map((p) => (
                <li
                  key={p.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.status === "connected"
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/40"
                        }`}
                      />
                      <span className="text-sm font-medium truncate">
                        {p.displayName}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums pl-4">
                      {t(
                        "quiz:controlRoom.participantStats",
                        "{{score}} pts • {{correct}} acertos",
                        { score: p.score, correct: p.correctCount },
                      )}
                    </p>
                  </div>
                  <ParticipantActions
                    compact
                    name={p.displayName}
                    busy={busyAction === `p-${p.id}`}
                    onModerate={(block) =>
                      void handleRemoveParticipant(p.id, block)
                    }
                  />
                </li>
              ))
            )}
          </ul>
        )}

        {activeTab === "leaderboard" && (
          <ol className="space-y-2">
            {state.leaderboard.length === 0 ? (
              <li>
                <EmptyState
                  className="border-0 bg-transparent p-4"
                  title={t(
                    "quiz:controlRoom.emptyLeaderboard",
                    "Placar vazio até o momento.",
                  )}
                />
              </li>
            ) : (
              state.leaderboard.map((entry) => (
                <li
                  key={entry.participantId}
                  className="p-2.5 rounded-lg bg-background border border-border flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-xs font-bold text-muted-foreground tabular-nums">
                      #{entry.rank}
                    </span>
                    <span className="font-medium truncate">
                      {entry.displayName}
                    </span>
                    {entry.rankDelta > 0 ? (
                      <ArrowUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : entry.rankDelta < 0 ? (
                      <ArrowDown className="w-3.5 h-3.5 text-destructive shrink-0" />
                    ) : (
                      <Minus className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                    )}
                  </div>
                  <span className="font-semibold tabular-nums text-xs">
                    {entry.score} pts
                  </span>
                </li>
              ))
            )}
          </ol>
        )}

        {activeTab === "grading" && (
          <div className="space-y-3">
            {state.typedAnswerGroups.length === 0 ? (
              <EmptyState
                className="border-0 bg-transparent p-4"
                title={t(
                  "quiz:controlRoom.noTypedAnswers",
                  "Nenhuma resposta digitada para corrigir nesta pergunta.",
                )}
              />
            ) : (
              state.typedAnswerGroups.map((group) => (
                <div
                  key={group.normalizedText}
                  className="p-3 rounded-lg bg-background border border-border space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        &ldquo;{group.sampleText}&rdquo;
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {group.count}{" "}
                        {group.count === 1
                          ? t("quiz:controlRoom.responseSingular", "resposta")
                          : t(
                              "quiz:controlRoom.responsePlural",
                              "respostas",
                            )}{" "}
                        ({group.participantNames.slice(0, 3).join(", ")}
                        {group.participantNames.length > 3 ? "..." : ""})
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        group.isCorrect === true
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : group.isCorrect === false
                            ? "bg-destructive/15 text-destructive"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {group.isCorrect === true
                        ? t("quiz:controlRoom.accepted", "Aceita")
                        : group.isCorrect === false
                          ? t("quiz:controlRoom.rejected", "Rejeitada")
                          : t("quiz:controlRoom.pendingStatus", "Pendente")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => void handleCorrectGroup(group, true)}
                      disabled={busyAction === `grade-${group.normalizedText}`}
                      className="h-auto flex-1 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t("quiz:controlRoom.markCorrect", "Marcar correta")}
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => void handleCorrectGroup(group, false)}
                      disabled={busyAction === `grade-${group.normalizedText}`}
                      className="h-auto flex-1 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-destructive/40 bg-destructive/10 text-destructive text-xs font-medium hover:bg-destructive/20 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {t("quiz:controlRoom.markIncorrect", "Marcar incorreta")}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "events" && (
          <ul className="space-y-2">
            {state.recentEvents.length === 0 ? (
              <li>
                <EmptyState
                  className="border-0 bg-transparent p-4"
                  title={t(
                    "quiz:controlRoom.noRecentEvents",
                    "Sem eventos recentes.",
                  )}
                />
              </li>
            ) : (
              state.recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="p-2.5 rounded-lg bg-background border border-border text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {ev.eventType}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-muted-foreground">Ator: {ev.actorId}</p>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </aside>
  );
}
