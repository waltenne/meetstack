import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@meetstack/ui";
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Play,
  RotateCcw,
  StopCircle,
  Trash2,
  X,
} from "lucide-react";
import type {
  PresentationQaRound,
  PresentationQuestion,
} from "@meetstack/contracts";

export interface QaOpenConfig {
  targetAnswers: number | null;
  durationMinutes: number | null;
  moderation: "manual" | "auto";
}

interface RemoteQaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  qa: PresentationQaRound;
  questions: PresentationQuestion[];
  nowMs: number;
  qaTab: "pending" | "approved" | "answered" | "all";
  onQaTabChange: (tab: "pending" | "approved" | "answered" | "all") => void;
  qaOpenConfig: QaOpenConfig;
  onQaOpenConfigChange: (
    updater: (prev: QaOpenConfig) => QaOpenConfig,
  ) => void;
  onOpenQa: () => void;
  onCloseQaRound: () => void;
  onToggleStageVisibility: (show: boolean) => void;
  onToggleSubmissions: (accepting: boolean) => void;
  onPublishQuestion: (id: string) => void;
  onHighlightQuestion: (id: string) => void;
  onAnswerQuestion: (id: string) => void;
  onDismissQuestion: (id: string) => void;
}

export function RemoteQaDialog({
  open,
  onOpenChange,
  qa,
  questions,
  nowMs,
  qaTab,
  onQaTabChange,
  qaOpenConfig,
  onQaOpenConfigChange,
  onOpenQa,
  onCloseQaRound,
  onToggleStageVisibility,
  onToggleSubmissions,
  onPublishQuestion,
  onHighlightQuestion,
  onAnswerQuestion,
  onDismissQuestion,
}: RemoteQaDialogProps) {
  const filteredQuestions = questions.filter((q) => {
    if (qaTab === "pending") return q.status === "pending";
    if (qaTab === "approved")
      return q.status === "approved" || q.status === "highlighted";
    if (qaTab === "answered") return q.status === "answered";
    return true;
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#181F1A] border-[#334139] rounded-2xl p-4 sm:p-5 max-w-xl w-full max-h-[92vh] flex flex-col space-y-4 shadow-2xl overflow-hidden text-white">
        <DialogHeader className="pb-3 border-b border-[#334139] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-left">
              <div className="p-1.5 rounded-lg bg-teal/20 text-teal border border-teal/30">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Perguntas ao Vivo</span>
                  {qa.open && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {qa.acceptingSubmissions
                        ? "Envios Abertos"
                        : "Envios Fechados"}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-[11px] text-[#A1AAA2]">
                  Modere perguntas e destaque respostas no telão.
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="h-7 w-7 text-[#A1AAA2] hover:text-white hover:bg-[#28312B]"
              aria-label="Fechar modal"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-1">
          {!qa.open ? (
            <div className="space-y-4 py-2">
              <div className="p-3.5 rounded-xl bg-[#111513] border border-[#334139] space-y-3">
                <h4 className="text-xs font-bold text-[#A8C5AE] uppercase tracking-wider">
                  Configuração da Rodada
                </h4>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-medium text-[#F1F3EE]">
                      Meta de respostas:
                    </label>
                    <span className="text-[11px] text-[#A1AAA2]">
                      {qaOpenConfig.targetAnswers
                        ? `${qaOpenConfig.targetAnswers} perguntas`
                        : "Livre"}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: "Livre", val: null },
                      { label: "3", val: 3 },
                      { label: "5", val: 5 },
                      { label: "10", val: 10 },
                    ].map((opt) => (
                      <Button
                        key={opt.label}
                        type="button"
                        variant={
                          qaOpenConfig.targetAnswers === opt.val
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() =>
                          onQaOpenConfigChange((prev) => ({
                            ...prev,
                            targetAnswers: opt.val,
                          }))
                        }
                        className={`h-8 text-xs font-semibold ${
                          qaOpenConfig.targetAnswers === opt.val
                            ? "bg-teal text-white border-teal"
                            : "bg-[#1D2420] text-[#A1AAA2] border-[#334139] hover:text-white hover:bg-[#28312B]"
                        }`}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-medium text-[#F1F3EE]">
                      Duração do envio:
                    </label>
                    <span className="text-[11px] text-[#A1AAA2]">
                      {qaOpenConfig.durationMinutes
                        ? `${qaOpenConfig.durationMinutes} min`
                        : "Sem limite"}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: "Sem limite", val: null },
                      { label: "2 min", val: 2 },
                      { label: "5 min", val: 5 },
                      { label: "10 min", val: 10 },
                    ].map((opt) => (
                      <Button
                        key={opt.label}
                        type="button"
                        variant={
                          qaOpenConfig.durationMinutes === opt.val
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() =>
                          onQaOpenConfigChange((prev) => ({
                            ...prev,
                            durationMinutes: opt.val,
                          }))
                        }
                        className={`h-8 text-xs font-semibold ${
                          qaOpenConfig.durationMinutes === opt.val
                            ? "bg-teal text-white border-teal"
                            : "bg-[#1D2420] text-[#A1AAA2] border-[#334139] hover:text-white hover:bg-[#28312B]"
                        }`}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#F1F3EE]">
                    Publicação:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        onQaOpenConfigChange((prev) => ({
                          ...prev,
                          moderation: "manual",
                        }))
                      }
                      className={`h-auto flex-col items-start p-2.5 text-left whitespace-normal ${
                        qaOpenConfig.moderation === "manual"
                          ? "bg-teal/15 border-teal text-white ring-1 ring-teal/50"
                          : "bg-[#1D2420] border-[#334139] text-[#A1AAA2] hover:text-white"
                      }`}
                    >
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>Com moderação</span>
                        <span className="px-1.5 rounded text-[9px] bg-teal/20 text-teal font-mono">
                          Padrão
                        </span>
                      </div>
                      <p className="text-[10px] text-[#A1AAA2] mt-0.5 font-normal">
                        Perguntas entram na fila privada para aprovação prévia.
                      </p>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        onQaOpenConfigChange((prev) => ({
                          ...prev,
                          moderation: "auto",
                        }))
                      }
                      className={`h-auto flex-col items-start p-2.5 text-left whitespace-normal ${
                        qaOpenConfig.moderation === "auto"
                          ? "bg-teal/15 border-teal text-white ring-1 ring-teal/50"
                          : "bg-[#1D2420] border-[#334139] text-[#A1AAA2] hover:text-white"
                      }`}
                    >
                      <div className="text-xs font-bold text-white">
                        Automática
                      </div>
                      <p className="text-[10px] text-[#A1AAA2] mt-0.5 font-normal">
                        Perguntas chegam à plateia e ao telão assim que
                        enviadas.
                      </p>
                    </Button>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                onClick={onOpenQa}
                className="w-full py-3 bg-teal hover:bg-teal/90 text-white font-bold text-sm gap-2 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Abrir perguntas</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#111513] border border-[#334139] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono">
                    <Clock className="w-3.5 h-3.5 text-teal" />
                    <span className="font-bold text-white">
                      {qa.closesAt && qa.open
                        ? `${Math.max(0, Math.ceil((qa.closesAt - nowMs) / 1000))}s restantes`
                        : "Sem limite de tempo"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#A8C5AE]">
                      {qa.targetAnswers
                        ? `${qa.answeredCount} de ${qa.targetAnswers} respondidas`
                        : `${qa.answeredCount} respondidas`}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#1D2420] text-[#A1AAA2] font-mono text-[10px] border border-[#334139]">
                      {questions.filter((q) => q.status === "pending").length}{" "}
                      pendentes
                    </span>
                  </div>
                </div>

                {qa.targetAnswers && (
                  <div className="w-full bg-[#1D2420] h-2 rounded-full overflow-hidden border border-[#334139]/40">
                    <div
                      className="bg-teal h-full transition-all duration-300 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (qa.answeredCount / qa.targetAnswers) * 100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#334139]/60">
                  <div className="flex items-center gap-1.5">
                    {qa.highlightedQuestionId &&
                      (qa.showOnStage ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => onToggleStageVisibility(false)}
                          className="h-7 gap-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs border border-zinc-700"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Voltar aos slides</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => onToggleStageVisibility(true)}
                          className="h-7 gap-1 bg-teal hover:bg-teal/90 text-white text-xs font-semibold"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Mostrar pergunta novamente</span>
                        </Button>
                      ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {qa.acceptingSubmissions ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onToggleSubmissions(false)}
                        className="h-7 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/20 text-xs"
                      >
                        Fechar envios
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onToggleSubmissions(true)}
                        className="h-7 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/20 text-xs"
                      >
                        Reabrir envios
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onCloseQaRound}
                      className="h-7 gap-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20 text-xs"
                    >
                      <StopCircle className="w-3 h-3" />
                      <span>Encerrar rodada</span>
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex border-b border-[#334139] text-xs font-medium">
                {[
                  {
                    key: "pending" as const,
                    label: "Pendentes",
                    count: questions.filter((q) => q.status === "pending")
                      .length,
                  },
                  {
                    key: "approved" as const,
                    label: "Publicadas",
                    count: questions.filter(
                      (q) =>
                        q.status === "approved" || q.status === "highlighted",
                    ).length,
                  },
                  {
                    key: "answered" as const,
                    label: "Respondidas",
                    count: questions.filter((q) => q.status === "answered")
                      .length,
                  },
                  {
                    key: "all" as const,
                    label: "Todas",
                    count: questions.length,
                  },
                ].map((tab) => (
                  <Button
                    key={tab.key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onQaTabChange(tab.key)}
                    className={`rounded-none pb-2 px-3 border-b-2 gap-1.5 text-xs ${
                      qaTab === tab.key
                        ? "border-teal text-white font-bold"
                        : "border-transparent text-[#A1AAA2] hover:text-white"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="px-1.5 rounded-full bg-[#1D2420] text-[10px] font-mono">
                      {tab.count}
                    </span>
                  </Button>
                ))}
              </div>

              <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                {filteredQuestions.map((q) => {
                  const isHighlighted = qa.highlightedQuestionId === q.id;
                  const isAnswered = q.status === "answered";
                  return (
                    <div
                      key={q.id}
                      className={`p-3 rounded-xl border transition-all ${
                        isHighlighted
                          ? "bg-teal/15 border-teal ring-1 ring-teal/50 shadow-sm"
                          : isAnswered
                            ? "bg-[#111513]/60 border-[#28312B] opacity-80"
                            : "bg-[#1D2420] border-[#334139]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold text-white">
                              {q.authorName || "Anônimo"}
                            </span>
                            {isHighlighted && (
                              <span className="px-2 py-0.5 rounded-full bg-teal text-white text-[10px] font-bold animate-pulse">
                                NO TELÃO
                              </span>
                            )}
                            {isAnswered && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-medium flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Respondida</span>
                              </span>
                            )}
                            {q.status === "pending" && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-medium">
                                Moderação
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[#F1F3EE] leading-snug">
                            {q.text}
                          </p>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => onDismissQuestion(q.id)}
                          className="h-7 w-7 text-[#A1AAA2] hover:text-red-400 hover:bg-red-500/10 shrink-0"
                          title="Descartar pergunta"
                          aria-label="Descartar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>

                      {Object.keys(q.reactions || {}).length > 0 && (
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[#334139]/50 text-xs">
                          {Object.entries(q.reactions).map(([emoji, count]) => (
                            <span
                              key={emoji}
                              className="px-2 py-0.5 rounded-md bg-[#111513] border border-[#334139] font-mono text-[11px] text-[#A1AAA2]"
                            >
                              {emoji} {count}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-[#334139]/40">
                        {q.status === "pending" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onPublishQuestion(q.id)}
                            className="h-7 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border-blue-500/20 text-xs font-semibold"
                          >
                            Publicar
                          </Button>
                        )}

                        {!isHighlighted && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => onHighlightQuestion(q.id)}
                            className="h-7 gap-1 bg-teal hover:bg-teal/90 text-white text-xs font-bold"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Mostrar no telão</span>
                          </Button>
                        )}

                        {!isAnswered && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onAnswerQuestion(q.id)}
                            className="h-7 gap-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Marcar como respondida</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {filteredQuestions.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#A1AAA2] border border-dashed border-[#334139] rounded-xl">
                    Nenhuma pergunta nesta categoria.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
