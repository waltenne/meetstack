import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Edit3,
  Play,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  History,
  Cloud,
  Radio,
  BarChart3,
  MessageSquare,
  Users,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import type {
  QuizStatus,
  WordCloudActivity,
  WordCloudDashboardMetrics,
  WordCloudSessionSummary,
} from "@meetstack/contracts";
import {
  AlertDialog,
  Badge,
  Button,
  CreateResourceDialog,
  EngagementCatalogHeader,
  EngagementEmptyState,
  EngagementResourceCard,
  EngagementResourceTable,
  Input,
  Sheet,
  type CatalogViewMode,
  type EngagementTableColumn,
} from "@meetstack/ui";
import { wordCloudApi } from "./word-cloud-client.js";

interface WordCloudDashboardProps {
  onOpenBuilder: (activityId: string) => void;
  onStartSession: (activityId: string) => void;
  onOpenResults: (sessionId: string) => void;
}

const STATUS_LABEL: Record<QuizStatus, string> = {
  draft: "Ativo",
  published: "Ativo",
  archived: "Desativado",
};

const STATUS_VARIANT: Record<QuizStatus, "secondary" | "default" | "outline"> =
  {
    draft: "default",
    published: "default",
    archived: "outline",
  };

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function WordCloudMiniPreview({ activity }: { activity: WordCloudActivity }) {
  const firstPrompt = activity.questions[0]?.prompt || activity.title;
  const mode = activity.questions[0]?.defaultVisualization ?? "classic";
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primary/10 via-card to-muted/60 p-4 text-center">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <span className="text-base font-bold text-primary">Inovação</span>
        <span className="text-xs font-semibold text-foreground/80">
          Comunidade
        </span>
        <span className="text-sm font-semibold text-primary/80">Ideias</span>
        <span className="text-[11px] text-muted-foreground">Futuro</span>
      </div>
      <p className="line-clamp-1 max-w-[90%] text-[11px] font-medium text-muted-foreground">
        {firstPrompt}
      </p>
      <span className="rounded-full border border-border bg-card/80 px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {mode.replace("_", " ")}
      </span>
    </div>
  );
}

export function WordCloudDashboard({
  onOpenBuilder,
  onStartSession,
  onOpenResults,
}: WordCloudDashboardProps) {
  const { t } = useTranslation(["wordCloud", "common"]);
  const [metrics, setMetrics] = useState<WordCloudDashboardMetrics | null>(
    null,
  );
  const [items, setItems] = useState<WordCloudActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<QuizStatus | "all">("all");
  const [viewMode, setViewMode] = useState<CatalogViewMode>("grid");

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newPrompt, setNewPrompt] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WordCloudActivity | null>(
    null,
  );
  const [historyTarget, setHistoryTarget] = useState<WordCloudActivity | null>(
    null,
  );
  const [historySessions, setHistorySessions] = useState<
    WordCloudSessionSummary[]
  >([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, list] = await Promise.all([
        wordCloudApi.getMetrics(),
        wordCloudApi.listActivities({
          search: search || undefined,
          status: statusFilter,
        }),
      ]);
      setMetrics(m);
      setItems(list.items);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar nuvens de palavras",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [search, statusFilter]);

  const handleCreate = async (title: string) => {
    setCreating(true);
    try {
      const created = await wordCloudApi.createActivity({
        title,
        questions: [
          {
            id: `wcq_${Date.now()}`,
            position: 0,
            prompt: newPrompt.trim() || title,
            description: "",
            imageUrl: null,
            placeholder: "Digite sua resposta...",
            timeLimitSeconds: null,
            maxWordsPerSubmission: 2,
            maxCharsPerSubmission: 60,
            maxSubmissionsPerParticipant: 3,
            preventDuplicatePerParticipant: true,
            defaultVisualization: "classic",
          },
        ],
      });
      setNewModalOpen(false);
      setNewPrompt("");
      onOpenBuilder(created.id);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao criar nuvem de palavras",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicate = async (item: WordCloudActivity) => {
    try {
      await wordCloudApi.duplicateActivity(item.id);
      showToast(`"${item.title}" duplicada.`);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao duplicar");
    }
  };

  const handleArchiveToggle = async (item: WordCloudActivity) => {
    try {
      if (item.status === "archived") {
        await wordCloudApi.restoreActivity(item.id);
        showToast(`"${item.title}" restaurada.`);
      } else {
        await wordCloudApi.archiveActivity(item.id);
        showToast(`"${item.title}" arquivada.`);
      }
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar status");
    }
  };

  const handleOpenHistory = async (item: WordCloudActivity) => {
    setHistoryTarget(item);
    try {
      const res = await wordCloudApi.listSessions(item.id);
      setHistorySessions(res);
    } catch {
      setHistorySessions([]);
    }
  };

  const columns: EngagementTableColumn<WordCloudActivity>[] = [
    {
      key: "title",
      header: "Título",
      render: (item) => (
        <div>
          <p className="font-medium text-foreground">{item.title}</p>
          <p className="text-xs text-muted-foreground line-clamp-1">
            {item.questions[0]?.prompt || "Sem enunciado"}
          </p>
        </div>
      ),
    },
    {
      key: "questions",
      header: t("wordCloud:questions", "Perguntas"),
      render: (item) => (
        <span className="tabular-nums text-muted-foreground">
          {item.questions.length}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item) => (
        <Badge variant={STATUS_VARIANT[item.status]} className="text-[11px]">
          {STATUS_LABEL[item.status]}
        </Badge>
      ),
    },
    {
      key: "updated",
      header: "Atualização",
      className: "hidden md:table-cell",
      render: (item) => (
        <span className="text-xs text-muted-foreground">
          {formatDate(item.updatedAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ações",
      className: "text-right",
      render: (item) => (
        <div
          className="inline-flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenBuilder(item.id)}
            title="Editar no Studio"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onStartSession(item.id)}
            title="Iniciar sessão"
          >
            <Play className="h-3.5 w-3.5 text-primary" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleOpenHistory(item)}
            title="Histórico de sessões"
          >
            <History className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleDuplicate(item)}
            title="Duplicar"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteTarget(item)}
            title="Excluir"
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <EngagementCatalogHeader
        title="Nuvens de palavras"
        description="Colete ideias e opiniões em tempo real e visualize as palavras mais mencionadas."
        createLabel="Nova nuvem"
        onCreate={() => setNewModalOpen(true)}
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Buscar nuvens..."
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        metrics={
          metrics && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {[
                {
                  label: "Total de nuvens",
                  value: metrics.totalActivities,
                  icon: Cloud,
                },
                {
                  label: "Sessões ativas",
                  value: metrics.activeSessions,
                  icon: Radio,
                },
                {
                  label: "Sessões realizadas",
                  value: metrics.completedSessions,
                  icon: BarChart3,
                },
                {
                  label: "Respostas coletadas",
                  value: metrics.totalResponses,
                  icon: MessageSquare,
                },
                {
                  label: "Participações",
                  value: metrics.totalParticipations,
                  icon: Users,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3"
                  >
                    <div>
                      <div className="text-xs text-muted-foreground">
                        {kpi.label}
                      </div>
                      <div className="text-2xl font-bold tabular-nums text-foreground">
                        {kpi.value}
                      </div>
                    </div>
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                );
              })}
            </div>
          )
        }
        filters={
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/50 p-0.5">
            {(["all", "published", "archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {st === "all"
                  ? "Todas"
                  : st === "published"
                    ? "Ativas"
                    : "Desativadas"}
              </button>
            ))}
          </div>
        }
      />

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-xl border border-border bg-card"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EngagementEmptyState
          icon={<Cloud className="h-5 w-5" />}
          title="Crie sua primeira nuvem de palavras"
          description="Faça uma pergunta aberta para a audiência e veja os termos mais mencionados crescerem em tempo real."
          actionLabel="Nova nuvem"
          onAction={() => setNewModalOpen(true)}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <EngagementResourceCard
              key={item.id}
              title={item.title}
              subtitle={item.questions[0]?.prompt || "Sem enunciado definido"}
              statusLabel={STATUS_LABEL[item.status]}
              statusVariant={STATUS_VARIANT[item.status]}
              preview={<WordCloudMiniPreview activity={item} />}
              onOpen={() => onOpenBuilder(item.id)}
              meta={
                <>
                  <span>{item.questions.length} pergunta(s)</span>
                  <span>·</span>
                  <span>Atualizado {formatDate(item.updatedAt)}</span>
                </>
              }
              actions={
                <>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpenBuilder(item.id)}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Edit3 className="h-3 w-3" />
                      Studio
                    </Button>
                    <Button
                      size="sm"
                      disabled={item.status === "archived"}
                      onClick={() => onStartSession(item.id)}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Play className="h-3 w-3" />
                      Iniciar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void (async () => {
                          if (item.status === "archived") {
                            await wordCloudApi.restoreActivity(item.id);
                            showToast(`"${item.title}" ativada.`);
                          } else {
                            await wordCloudApi.archiveActivity(item.id);
                            showToast(`"${item.title}" desativada.`);
                          }
                          await loadData();
                        })()
                      }
                      className="h-7 px-2 text-xs"
                    >
                      {item.status === "archived" ? "Ativar" : "Desativar"}
                    </Button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      onClick={() => void handleOpenHistory(item)}
                      title="Histórico"
                    >
                      <History className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      onClick={() => void handleDuplicate(item)}
                      title="Duplicar"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      onClick={() => void handleArchiveToggle(item)}
                      title={
                        item.status === "archived" ? "Restaurar" : "Arquivar"
                      }
                    >
                      {item.status === "archived" ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive"
                      onClick={() => setDeleteTarget(item)}
                      title="Excluir"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </>
              }
            />
          ))}
        </div>
      ) : (
        <EngagementResourceTable
          items={items}
          keyExtractor={(item) => item.id}
          columns={columns}
          onRowClick={(item) => onOpenBuilder(item.id)}
        />
      )}

      <CreateResourceDialog
        open={newModalOpen}
        onOpenChange={setNewModalOpen}
        title="Nova nuvem de palavras"
        description="Defina o nome e a pergunta inicial para abrir o Word Cloud Studio."
        nameLabel="Título da atividade"
        namePlaceholder="Ex.: Termômetro do Evento"
        submitLabel="Criar e abrir Studio"
        loading={creating}
        onSubmit={handleCreate}
        extraFields={
          <div className="space-y-1.5">
            <label
              htmlFor="wc-initial-prompt"
              className="block text-xs font-medium text-foreground"
            >
              Pergunta inicial (opcional)
            </label>
            <Input
              id="wc-initial-prompt"
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Ex.: Em uma palavra, qual sua expectativa para hoje?"
              disabled={creating}
            />
          </div>
        }
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Excluir nuvem de palavras?"
        description={`A atividade "${deleteTarget?.title ?? ""}" será removida permanentemente.`}
        confirmLabel="Excluir"
        variant="danger"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await wordCloudApi.deleteActivity(deleteTarget.id);
            showToast(`"${deleteTarget.title}" excluída.`);
            setDeleteTarget(null);
            await loadData();
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Erro ao excluir");
          }
        }}
      />

      <Sheet
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null);
        }}
        title={`Histórico — ${historyTarget?.title ?? ""}`}
        description="Sessões realizadas para esta nuvem de palavras."
        size="md"
      >
        {historySessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma sessão registrada ainda para esta atividade.
          </p>
        ) : (
          <div className="space-y-2">
            {historySessions.map((s) => (
              <div
                key={s.sessionId}
                className="flex items-center justify-between rounded-xl border border-border bg-background p-3 text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-foreground">
                    {s.joinCode}
                  </p>
                  <p className="text-muted-foreground">
                    {s.participantCount} participantes · {s.totalResponses}{" "}
                    respostas · {formatDate(s.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setHistoryTarget(null);
                    onOpenResults(s.sessionId);
                  }}
                >
                  Resultados
                </Button>
              </div>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}
