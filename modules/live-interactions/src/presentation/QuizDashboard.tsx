import type {
  QuizDashboardMetrics,
  QuizDefinition,
  QuizSessionSummary,
  QuizStatus,
} from "@meetstack/contracts";
import {
  AlertDialog,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Textarea,
  Toast,
} from "@meetstack/ui";
import {
  Archive,
  BarChart3,
  FileText,
  Plus,
  Radio,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEngagementPermissions } from "./EngagementAccess.js";
import { quizApi } from "./quiz-client.js";
import { STATUS_BADGE, formatDate } from "./quiz-list-format.js";
import { QuizFilters } from "./QuizFilters.js";
import { QuizListTable } from "./QuizListTable.js";
import { useDashboardToast } from "./useDashboardToast.js";

interface QuizDashboardProps {
  onOpenBuilder: (quizId: string, createdAsDraft?: boolean) => void;
  onStartSession: (quizId: string) => void;
  onOpenResults: (sessionId: string, quizId: string) => void;
}

function readInitialFilter(): {
  status: QuizStatus | "active";
  search: string;
} {
  if (typeof window === "undefined") return { status: "active", search: "" };
  const params = new URLSearchParams(window.location.search);
  const st = params.get("status");
  const status: QuizStatus | "active" =
    st === "draft" || st === "published" || st === "archived" ? st : "active";
  return { status, search: params.get("q") ?? "" };
}

export function QuizDashboard({
  onOpenBuilder,
  onStartSession,
  onOpenResults,
}: QuizDashboardProps) {
  const can = useEngagementPermissions();
  const { t } = useTranslation(["quiz", "common"]);
  const initial = readInitialFilter();
  const [metrics, setMetrics] = useState<QuizDashboardMetrics | null>(null);
  const [quizzes, setQuizzes] = useState<QuizDefinition[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(initial.search);
  const [statusFilter, setStatusFilter] = useState<QuizStatus | "active">(
    initial.status,
  );
  const [sortBy, setSortBy] = useState<"title" | "createdAt" | "updatedAt">(
    "updatedAt",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [renameTarget, setRenameTarget] = useState<QuizDefinition | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<QuizDefinition | null>(null);
  const [historyTarget, setHistoryTarget] = useState<QuizDefinition | null>(
    null,
  );
  const [historySessions, setHistorySessions] = useState<QuizSessionSummary[]>(
    [],
  );
  const { toast, showToast } = useDashboardToast(3500);
  const importRef = useRef<HTMLInputElement>(null);

  // Sync filters to URL without losing route
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (statusFilter === "active") url.searchParams.delete("status");
    else url.searchParams.set("status", statusFilter);
    if (!search.trim()) url.searchParams.delete("q");
    else url.searchParams.set("q", search.trim());
    window.history.replaceState({}, "", url.toString());
  }, [statusFilter, search]);

  // Close dropdown menu on Escape or outside click
  useEffect(() => {
    if (!openMenuId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    const onClick = () => setOpenMenuId(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [openMenuId]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, list] = await Promise.all([
        quizApi.getMetrics(),
        quizApi.listQuizzes({
          search: search || undefined,
          status: statusFilter,
          sortBy,
          sortOrder,
          page,
          pageSize: 10,
        }),
      ]);
      setMetrics(m);
      setQuizzes(list.items);
      setTotal(list.total);
      setTotalPages(list.totalPages);
      setSelectedIds(new Set());
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:dashboard.loadError", "Erro ao carregar quizzes"),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [search, statusFilter, sortBy, sortOrder, page]);

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (!newTitle.trim()) {
      setCreateError(
        t("quiz:dashboard.titleRequired", "Informe um título para o quiz."),
      );
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await quizApi.createQuiz({
        title: newTitle.trim(),
        description: newDescription.trim(),
      });
      setNewModalOpen(false);
      setNewTitle("");
      setNewDescription("");
      onOpenBuilder(created.id, true);
    } catch (err: unknown) {
      setCreateError(
        err instanceof Error
          ? err.message
          : t("quiz:dashboard.createError", "Erro ao criar quiz"),
      );
    } finally {
      setCreating(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await quizApi.importQuiz(text);
      showToast(
        t(
          "quiz:dashboard.importSuccess",
          'Quiz "{{title}}" importado com sucesso.',
          { title: imported.title },
        ),
      );
      void loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:dashboard.importError", "Falha ao importar arquivo JSON"),
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleDuplicate = async (quiz: QuizDefinition) => {
    setOpenMenuId(null);
    await quizApi.duplicateQuiz(quiz.id);
    showToast(
      t("quiz:dashboard.duplicateSuccess", 'Cópia de "{{title}}" criada.', {
        title: quiz.title,
      }),
    );
    void loadData();
  };

  const handleArchiveToggle = async (quiz: QuizDefinition) => {
    setOpenMenuId(null);
    if (quiz.status === "archived") {
      await quizApi.restoreQuiz(quiz.id);
      showToast(
        t(
          "quiz:dashboard.restoreSuccess",
          '"{{title}}" restaurado para rascunho.',
          { title: quiz.title },
        ),
      );
    } else {
      await quizApi.archiveQuiz(quiz.id);
      showToast(
        t("quiz:dashboard.archiveSuccess", '"{{title}}" arquivado.', {
          title: quiz.title,
        }),
      );
    }
    void loadData();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await quizApi.deleteQuiz(deleteTarget.id);
    setDeleteTarget(null);
    showToast(
      res.archivedInstead
        ? t(
            "quiz:dashboard.archivedInstead",
            "Quiz possui sessões históricas e foi arquivado para preservar resultados.",
          )
        : t(
            "quiz:dashboard.deletedPermanently",
            "Quiz excluído permanentemente.",
          ),
    );
    void loadData();
  };

  const handleBatchArchive = async () => {
    if (selectedIds.size === 0) return;
    await Promise.all([...selectedIds].map((id) => quizApi.archiveQuiz(id)));
    showToast(
      t("quiz:dashboard.batchArchived", "{{count}} quiz(zes) arquivado(s).", {
        count: selectedIds.size,
      }),
    );
    void loadData();
  };

  const handleOpenHistory = async (quiz: QuizDefinition) => {
    setOpenMenuId(null);
    setHistoryTarget(quiz);
    const list = await quizApi.listQuizSessions(quiz.id);
    setHistorySessions(list);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    await quizApi.updateQuiz(renameTarget.id, { title: renameValue.trim() });
    setRenameTarget(null);
    showToast(t("quiz:dashboard.titleUpdated", "Título atualizado."));
    void loadData();
  };

  const scorableCount = (q: QuizDefinition) =>
    q.questions.filter(
      (item) =>
        item.type === "single_choice" ||
        item.type === "multiple_choice" ||
        item.type === "type_answer",
    ).length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === quizzes.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(quizzes.map((q) => q.id)));
    }
  };

  const statusTabs: Array<{
    id: QuizStatus | "active";
    label: string;
    count?: number;
  }> = [
    {
      id: "active",
      label: t("quiz:status.active", "Ativos"),
      count: metrics?.availableQuizzes,
    },
    {
      id: "archived",
      label: t("quiz:status.disabledPlural", "Desativados"),
      count: metrics?.archivedQuizzes,
    },
  ];

  const creationActions = can("quiz.create") && (
    <>
      <Button
        variant="outline"
        type="button"
        onClick={() => importRef.current?.click()}
        className="h-auto quiz-pressable items-center gap-2 px-3.5 py-2 rounded-lg bg-card hover:bg-muted text-sm font-medium text-foreground"
      >
        <Upload className="w-4 h-4" />
        <span>{t("quiz:actions.importQuiz", "Importar")}</span>
      </Button>
      <Button
        variant="primary"
        type="button"
        onClick={() => {
          setCreateError(null);
          setNewModalOpen(true);
        }}
        className="h-auto quiz-pressable items-center gap-2 px-4 py-2 rounded-lg hover:opacity-90 text-sm font-semibold"
      >
        <Plus className="w-4 h-4" />
        <span>{t("quiz:actions.newQuiz", "Novo quiz")}</span>
      </Button>
    </>
  );
  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 quiz-animate-fade">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <span>
              {t("quiz:breadcrumbs.engagement", "Engajamento ao vivo")}
            </span>
            <span>/</span>
            <span className="text-foreground font-medium">
              {t("quiz:breadcrumbs.quizzes", "Quizzes")}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("quiz:title", "Quizzes")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              "quiz:subtitle",
              "Gerencie quizzes competitivos, sessões ao vivo e resultados.",
            )}
          </p>
        </div>

        {creationActions && (
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            {creationActions}
          </div>
        )}
      </div>

      {toast && <Toast variant="success" description={toast} />}
      {/* Streamlined 4-Card KPI Strip */}
      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: t("quiz:metrics.totalQuizzes", "Total de quizzes"),
              value: metrics.totalQuizzes,
              icon: FileText,
            },
            {
              label: t("quiz:metrics.activeSessions", "Sessões ativas"),
              value: metrics.activeSessions,
              icon: Radio,
              highlight: metrics.activeSessions > 0,
            },
            {
              label: t("quiz:metrics.completedSessions", "Sessões realizadas"),
              value: metrics.completedSessions,
              icon: BarChart3,
            },
            {
              label: t("quiz:metrics.totalParticipations", "Participações"),
              value: metrics.totalParticipations,
              icon: Users,
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="px-4 py-3 rounded-xl bg-card border border-border flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs text-muted-foreground truncate">
                    {kpi.label}
                  </div>
                  <div className="text-2xl font-bold text-foreground tabular-nums">
                    {kpi.value}
                  </div>
                </div>
                <div
                  className={`p-2 rounded-lg border ${
                    kpi.highlight
                      ? "bg-primary/10 border-primary/30 text-primary"
                      : "bg-muted/50 border-border text-muted-foreground"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Contextual Status Tabs + Search + Sort + View Mode */}
      <QuizFilters
        statusTabs={statusTabs}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        setPage={setPage}
        search={search}
        setSearch={setSearch}
        sortBy={sortBy}
        sortOrder={sortOrder}
        setSortBy={setSortBy}
        setSortOrder={setSortOrder}
        setViewMode={setViewMode}
        viewMode={viewMode}
      />

      {/* Batch Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="quiz-animate-slide-up px-4 py-2.5 rounded-xl bg-card border border-primary/30 flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">
            {t("quiz:dashboard.selectedCount", "{{count}} selecionado(s)", {
              count: selectedIds.size,
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              type="button"
              onClick={handleBatchArchive}
              className="h-auto px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground font-medium items-center gap-1.5"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>
                {t("quiz:dashboard.disableSelected", "Desativar selecionados")}
              </span>
            </Button>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="h-auto px-2 py-1.5 text-muted-foreground hover:text-foreground"
            >
              {t("quiz:dashboard.clearSelection", "Limpar")}
            </Button>
          </div>
        </div>
      )}

      {/* Content */}
      {error ? (
        <ErrorState
          title={error}
          action={
            <Button variant="outline" onClick={() => void loadData()}>
              {t("common:retry")}
            </Button>
          }
        />
      ) : loading ? (
        <LoadingState label={t("common:engagement.loading")} rows={3} />
      ) : quizzes.length === 0 ? (
        <EmptyState
          className="p-10 rounded-2xl border-solid bg-card"
          icon={<Sparkles className="w-5 h-5" />}
          title={
            search || statusFilter !== "active"
              ? t(
                  "quiz:dashboard.noResultsTitle",
                  "Nenhum resultado encontrado",
                )
              : t("quiz:dashboard.emptyTitle", "Crie seu primeiro quiz")
          }
          description={
            search || statusFilter !== "active"
              ? t(
                  "quiz:dashboard.noResultsDesc",
                  "Ajuste a busca ou limpe os filtros para visualizar outros quizzes.",
                )
              : t(
                  "quiz:dashboard.emptyDesc",
                  "Transforme apresentações, treinamentos e eventos em experiências interativas.",
                )
          }
          action={
            search || statusFilter !== "active" ? (
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("active");
                  setPage(1);
                }}
                className="h-auto px-3.5 py-2 rounded-lg bg-background text-xs font-medium hover:bg-muted"
              >
                {t("quiz:dashboard.clearFilters", "Limpar filtros")}
              </Button>
            ) : (
              can("quiz.create") && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => {
                      setCreateError(null);
                      setNewModalOpen(true);
                    }}
                    className="h-auto quiz-pressable items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t("quiz:dashboard.createQuiz", "Criar quiz")}</span>
                  </Button>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => importRef.current?.click()}
                    className="h-auto quiz-pressable items-center gap-2 px-3.5 py-2 rounded-lg bg-background text-sm font-medium hover:bg-muted"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{t("quiz:actions.importQuiz", "Importar quiz")}</span>
                  </Button>
                </div>
              )
            )
          }
        />
      ) : viewMode === "table" ? (
        <QuizListTable
          quizzes={quizzes}
          selectedIds={selectedIds}
          toggleSelectAll={toggleSelectAll}
          scorableCount={scorableCount}
          toggleSelect={toggleSelect}
          onOpenBuilder={onOpenBuilder}
          can={can}
          onStartSession={onStartSession}
          handleArchiveToggle={handleArchiveToggle}
          setOpenMenuId={setOpenMenuId}
          openMenuId={openMenuId}
          setRenameTarget={setRenameTarget}
          setRenameValue={setRenameValue}
          handleDuplicate={handleDuplicate}
          handleOpenHistory={handleOpenHistory}
          setDeleteTarget={setDeleteTarget}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quizzes.map((quiz) => {
            const badge = STATUS_BADGE[quiz.status];
            const count = scorableCount(quiz);
            return (
              <div
                key={quiz.id}
                className="p-4 rounded-xl bg-card border border-border hover:border-border/80 flex flex-col justify-between space-y-3 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium ${badge.className}`}
                    >
                      {t(badge.labelKey, badge.fallback)}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t(
                        "quiz:dashboard.questionsCount",
                        "{{count}} perguntas",
                        { count },
                      )}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground line-clamp-1">
                    {quiz.title}
                  </h3>
                  {quiz.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {quiz.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border">
                  <span>{formatDate(quiz.updatedAt)}</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => onOpenBuilder(quiz.id)}
                      className="h-auto px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground font-medium"
                    >
                      {t("quiz:actions.edit", "Editar")}
                    </Button>
                    {quiz.status === "published" && can("quiz.operate") && (
                      <Button
                        variant="primary"
                        type="button"
                        onClick={() => onStartSession(quiz.id)}
                        disabled={count === 0}
                        className="h-auto px-2.5 py-1 rounded-md font-semibold disabled:opacity-40"
                      >
                        {t("quiz:dashboard.start", "Iniciar")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t(
              "quiz:dashboard.pagination",
              "Página {{page}} de {{totalPages}} ({{total}} quizzes)",
              { page, totalPages, total },
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="h-auto px-3 py-1.5 rounded-lg bg-card disabled:opacity-40"
            >
              {t("quiz:dashboard.previous", "Anterior")}
            </Button>
            <Button
              variant="outline"
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-auto px-3 py-1.5 rounded-lg bg-card disabled:opacity-40"
            >
              {t("quiz:dashboard.next", "Próxima")}
            </Button>
          </div>
        </div>
      )}

      {/* Create Quiz Modal */}
      {newModalOpen && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setNewModalOpen(false);
          }}
        >
          <DialogContent
            hideCloseButton
            aria-describedby={undefined}
            className="block w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto"
          >
            <form onSubmit={handleCreateQuiz} className="space-y-4">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-lg font-bold text-foreground">
                  {t("quiz:actions.newQuiz", "Novo quiz")}
                </DialogTitle>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  aria-label={t("quiz:dashboard.closeAria", "Fechar")}
                  className="h-auto p-1 rounded-md text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {createError && (
                <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs">
                  {createError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="new-quiz-title"
                  className="text-xs font-medium text-foreground"
                >
                  {t("quiz:dashboard.quizTitleLabel", "Título do quiz")}
                </label>
                <Input
                  id="new-quiz-title"
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder={t(
                    "quiz:dashboard.quizTitlePlaceholder",
                    "Ex: DevOps & Kubernetes Challenge",
                  )}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="new-quiz-desc"
                  className="text-xs font-medium text-foreground"
                >
                  {t("quiz:dashboard.quizDescLabel", "Descrição (opcional)")}
                </label>
                <Textarea
                  id="new-quiz-desc"
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder={t(
                    "quiz:dashboard.quizDescPlaceholder",
                    "Descreva o tema e objetivo do quiz...",
                  )}
                  className="min-h-0 rounded-lg border-border text-foreground"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setNewModalOpen(false);
                    importRef.current?.click();
                  }}
                  className="h-auto px-0 py-0 text-xs text-muted-foreground hover:text-foreground underline"
                >
                  {t("quiz:dashboard.orImportJson", "Ou importar JSON")}
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setNewModalOpen(false)}
                    className="h-auto px-3.5 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground"
                  >
                    {t("quiz:actions.cancel", "Cancelar")}
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={creating || !newTitle.trim()}
                    className="h-auto quiz-pressable px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                  >
                    {creating
                      ? t("quiz:dashboard.creating", "Criando...")
                      : t("quiz:dashboard.createAndEdit", "Criar e editar")}
                  </Button>
                </div>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setRenameTarget(null);
          }}
        >
          <DialogContent
            hideCloseButton
            aria-describedby={undefined}
            className="block w-[calc(100%-2rem)] max-w-sm max-h-[90dvh] overflow-y-auto"
          >
            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <DialogTitle className="text-base font-bold text-foreground">
                {t("quiz:dashboard.renameTitle", "Renomear quiz")}
              </DialogTitle>
              <Input
                type="text"
                required
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="h-auto px-3 py-1.5 rounded-lg text-xs"
                >
                  {t("quiz:actions.cancel", "Cancelar")}
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  className="h-auto px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                >
                  {t("quiz:actions.save", "Salvar")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          title={t(
            "quiz:dashboard.deleteConfirmTitle",
            'Excluir "{{title}}"?',
            {
              title: deleteTarget.title,
            },
          )}
          description={t(
            "quiz:dashboard.deleteConfirmDesc",
            "Se o quiz já possuir sessões realizadas, ele será arquivado automaticamente para preservar o histórico de resultados. Caso contrário, será removido permanentemente.",
          )}
          cancelLabel={t("quiz:actions.cancel", "Cancelar")}
          confirmLabel={t("quiz:dashboard.confirmDelete", "Confirmar exclusão")}
          variant="danger"
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Session History Modal */}
      {historyTarget && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setHistoryTarget(null);
          }}
        >
          <DialogContent
            hideCloseButton
            aria-describedby={undefined}
            className="block w-[calc(100%-2rem)] max-w-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <DialogTitle className="text-base font-bold text-foreground">
                  {t(
                    "quiz:dashboard.historyTitle",
                    "Histórico de sessões — {{title}}",
                    { title: historyTarget.title },
                  )}
                </DialogTitle>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setHistoryTarget(null)}
                  className="h-auto px-0 py-0 text-xs text-muted-foreground hover:text-foreground"
                >
                  {t("quiz:dashboard.close", "Fechar")}
                </Button>
              </div>
              {historySessions.length === 0 ? (
                <EmptyState
                  className="border-0 bg-transparent p-4"
                  title={t(
                    "quiz:dashboard.noSessionsYet",
                    "Nenhuma sessão executada para este quiz ainda.",
                  )}
                />
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {historySessions.map((s) => (
                    <div
                      key={s.sessionId}
                      className="p-3 rounded-xl bg-background border border-border flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">
                          {t(
                            "quiz:dashboard.sessionCodeStatus",
                            "Código #{{code}} · {{status}}",
                            { code: s.joinCode, status: s.status },
                          )}
                        </div>
                        <div className="text-muted-foreground">
                          {t(
                            "quiz:dashboard.participantsCount",
                            "{{count}} participantes",
                            { count: s.participantCount },
                          )}{" "}
                          · {formatDate(s.createdAt)}
                        </div>
                      </div>
                      {can("quiz.operate") && (
                        <Button
                          variant="primary"
                          type="button"
                          onClick={() => {
                            setHistoryTarget(null);
                            onOpenResults(s.sessionId, s.quizId);
                          }}
                          className="h-auto px-3 py-1.5 rounded-lg font-medium"
                        >
                          {t("quiz:dashboard.viewResults", "Ver resultados")}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
