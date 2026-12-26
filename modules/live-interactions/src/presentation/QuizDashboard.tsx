import { Input, Select, Textarea, Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@meetstack/ui";
import { useEngagementPermissions } from "./EngagementAccess.js";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Upload,
  Search,
  Edit3,
  Eye,
  Play,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  History,
  Download,
  MoreVertical,
  LayoutGrid,
  List,
  AlertCircle,
  CheckCircle2,
  FileText,
  Radio,
  Users,
  BarChart3,
  Sparkles,
  X,
} from "lucide-react";
import type {
  QuizDashboardMetrics,
  QuizDefinition,
  QuizSessionSummary,
  QuizStatus,
} from "@meetstack/contracts";
import { quizApi } from "./quiz-client.js";

interface QuizDashboardProps {
  onOpenBuilder: (quizId: string, createdAsDraft?: boolean) => void;
  onStartSession: (quizId: string) => void;
  onOpenResults: (sessionId: string, quizId: string) => void;
}

const STATUS_BADGE: Record<
  QuizStatus,
  { labelKey: string; fallback: string; className: string }
> = {
  draft: {
    labelKey: "quiz:status.activeSingle",
    fallback: "Ativo",
    className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/25",
  },
  published: {
    labelKey: "quiz:status.activeSingle",
    fallback: "Ativo",
    className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/25",
  },
  archived: {
    labelKey: "quiz:status.disabled",
    fallback: "Desativado",
    className: "bg-amber-500/10 text-amber-500 border-amber-500/25",
  },
};

function formatDuration(seconds: number): string {
  if (!seconds) return "—";
  const mins = Math.ceil(seconds / 60);
  return `${mins} min`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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
  const [toast, setToast] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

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

  // Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (newModalOpen) setNewModalOpen(false);
      if (renameTarget) setRenameTarget(null);
      if (deleteTarget) setDeleteTarget(null);
      if (historyTarget) setHistoryTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newModalOpen, renameTarget, deleteTarget, historyTarget]);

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

        {can("quiz.create") && (
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="quiz-pressable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-card hover:bg-muted text-sm font-medium text-foreground"
            >
              <Upload className="w-4 h-4" />
              <span>{t("quiz:actions.importQuiz", "Importar")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setNewModalOpen(true);
              }}
              className="quiz-pressable inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>{t("quiz:actions.newQuiz", "Novo quiz")}</span>
            </button>
          </div>
        )}
      </div>

      {toast && (
        <div className="quiz-animate-slide-up p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="text-xs font-semibold underline shrink-0"
          >
            {t("quiz:dashboard.retry", "Tentar novamente")}
          </button>
        </div>
      )}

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        <div
          role="tablist"
          aria-label={t(
            "quiz:dashboard.filterByStatusAria",
            "Filtrar quizzes por status",
          )}
          className="flex items-center gap-1 p-1 rounded-lg bg-muted/60 border border-border overflow-x-auto"
        >
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t(
                "quiz:dashboard.searchPlaceholder",
                "Buscar quizzes...",
              )}
              aria-label={t(
                "quiz:dashboard.searchPlaceholder",
                "Buscar quizzes",
              )}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-card border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <Select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(":") as [
                "title" | "createdAt" | "updatedAt",
                "asc" | "desc",
              ];
              setSortBy(sb);
              setSortOrder(so);
            }}
            aria-label={t("quiz:dashboard.sortAria", "Ordenar quizzes")}
            className="px-3 py-1.5 rounded-lg bg-card border border-border text-sm text-foreground"
          >
            <option value="updatedAt:desc">
              {t("quiz:dashboard.sortUpdated", "Atualizados recentemente")}
            </option>
            <option value="createdAt:desc">
              {t("quiz:dashboard.sortNewest", "Mais novos")}
            </option>
            <option value="title:asc">
              {t("quiz:dashboard.sortNameAsc", "Nome (A-Z)")}
            </option>
            <option value="title:desc">
              {t("quiz:dashboard.sortNameDesc", "Nome (Z-A)")}
            </option>
          </Select>

          <div className="flex items-center gap-0.5 p-1 rounded-lg bg-muted/60 border border-border">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label={t(
                "quiz:dashboard.tableViewAria",
                "Visualização em tabela",
              )}
              className={`p-1.5 rounded-md ${
                viewMode === "table"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-label={t(
                "quiz:dashboard.cardsViewAria",
                "Visualização em galeria",
              )}
              className={`p-1.5 rounded-md ${
                viewMode === "cards"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Batch Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="quiz-animate-slide-up px-4 py-2.5 rounded-xl bg-card border border-primary/30 flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">
            {t("quiz:dashboard.selectedCount", "{{count}} selecionado(s)", {
              count: selectedIds.size,
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBatchArchive}
              className="px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground font-medium inline-flex items-center gap-1.5"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>
                {t("quiz:dashboard.disableSelected", "Desativar selecionados")}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2 py-1.5 text-muted-foreground hover:text-foreground"
            >
              {t("quiz:dashboard.clearSelection", "Limpar")}
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      {error ? (
        <button type="button" onClick={() => void loadData()}>
          {t("common:retry")}
        </button>
      ) : loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-14 rounded-xl bg-card border border-border animate-pulse"
            />
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <div className="p-10 rounded-2xl bg-card border border-border text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-muted border border-border flex items-center justify-center mx-auto text-muted-foreground">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              {search || statusFilter !== "active"
                ? t(
                    "quiz:dashboard.noResultsTitle",
                    "Nenhum resultado encontrado",
                  )
                : t("quiz:dashboard.emptyTitle", "Crie seu primeiro quiz")}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {search || statusFilter !== "active"
                ? t(
                    "quiz:dashboard.noResultsDesc",
                    "Ajuste a busca ou limpe os filtros para visualizar outros quizzes.",
                  )
                : t(
                    "quiz:dashboard.emptyDesc",
                    "Transforme apresentações, treinamentos e eventos em experiências interativas.",
                  )}
            </p>
          </div>
          {search || statusFilter !== "active" ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("active");
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-lg border border-border bg-background text-xs font-medium hover:bg-muted"
            >
              {t("quiz:dashboard.clearFilters", "Limpar filtros")}
            </button>
          ) : (
            can("quiz.create") && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCreateError(null);
                    setNewModalOpen(true);
                  }}
                  className="quiz-pressable inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t("quiz:dashboard.createQuiz", "Criar quiz")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="quiz-pressable inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-background text-sm font-medium hover:bg-muted"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t("quiz:actions.importQuiz", "Importar quiz")}</span>
                </button>
              </div>
            )
          )}
        </div>
      ) : viewMode === "table" ? (
        <div className="rounded-xl border border-border bg-card">
          <div className="overflow-x-auto lg:overflow-visible">
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-border text-left text-xs text-muted-foreground">
                  <TableHead className="py-3 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label={t(
                        "quiz:dashboard.selectAllAria",
                        "Selecionar todos",
                      )}
                      checked={
                        quizzes.length > 0 &&
                        selectedIds.size === quizzes.length
                      }
                      onChange={toggleSelectAll}
                      className="accent-primary rounded"
                    />
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium">
                    {t("quiz:dashboard.colName", "Nome")}
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium">
                    {t("quiz:dashboard.colQuestions", "Perguntas")}
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium">
                    {t("quiz:dashboard.colStatus", "Status")}
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium hidden sm:table-cell">
                    {t("quiz:dashboard.colSessions", "Sessões")}
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium hidden md:table-cell">
                    {t("quiz:dashboard.colDuration", "Duração est.")}
                  </TableHead>
                  <TableHead className="py-3 px-3 font-medium hidden lg:table-cell">
                    {t("quiz:dashboard.colUpdated", "Atualização")}
                  </TableHead>
                  <TableHead className="py-3 px-4 font-medium text-right">
                    {t("quiz:dashboard.colActions", "Ações")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {quizzes.map((quiz, qRowIdx) => {
                  const badge = STATUS_BADGE[quiz.status];
                  const openUpwards =
                    quizzes.length > 2 && qRowIdx >= quizzes.length - 2;
                  const count = scorableCount(quiz);
                  return (
                    <TableRow
                      key={quiz.id}
                      className="hover:bg-muted/35 transition-colors"
                    >
                      <TableCell className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${quiz.title}`}
                          checked={selectedIds.has(quiz.id)}
                          onChange={() => toggleSelect(quiz.id)}
                          className="accent-primary rounded"
                        />
                      </TableCell>
                      <TableCell className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenBuilder(quiz.id)}
                          className="text-left group"
                        >
                          <div className="font-semibold text-foreground group-hover:text-primary transition-colors">
                            {quiz.title}
                          </div>
                          {quiz.description && (
                            <div className="text-xs text-muted-foreground line-clamp-1 max-w-xs">
                              {quiz.description}
                            </div>
                          )}
                        </button>
                      </TableCell>
                      <TableCell className="py-3 px-3 text-muted-foreground tabular-nums">
                        {count}
                      </TableCell>
                      <TableCell className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium ${badge.className}`}
                        >
                          {t(badge.labelKey, badge.fallback)}
                        </span>
                      </TableCell>
                      <TableCell className="py-3 px-3 text-muted-foreground tabular-nums hidden sm:table-cell">
                        {quiz.sessionsCount}
                      </TableCell>
                      <TableCell className="py-3 px-3 text-muted-foreground hidden md:table-cell">
                        {formatDuration(quiz.estimatedDurationSeconds)}
                      </TableCell>
                      <TableCell className="py-3 px-3 text-muted-foreground hidden lg:table-cell">
                        {formatDate(quiz.updatedAt)}
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right">
                        <div
                          className="inline-flex items-center gap-1.5 relative"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {quiz.status === "published" &&
                          can("quiz.operate") ? (
                            <button
                              type="button"
                              onClick={() => onStartSession(quiz.id)}
                              disabled={count === 0}
                              className="quiz-pressable inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold disabled:opacity-40"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {t("quiz:dashboard.start", "Iniciar")}
                              </span>
                            </button>
                          ) : quiz.status === "draft" ? (
                            <button
                              type="button"
                              onClick={() => onOpenBuilder(quiz.id)}
                              className="quiz-pressable inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-medium"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {t("quiz:dashboard.continue", "Continuar")}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleArchiveToggle(quiz)}
                              className="quiz-pressable inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-medium"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">
                                {t("quiz:actions.activate", "Ativar")}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId(
                                openMenuId === quiz.id ? null : quiz.id,
                              )
                            }
                            aria-label={t(
                              "quiz:dashboard.moreActionsAria",
                              "Mais ações",
                            )}
                            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {openMenuId === quiz.id && (
                            <div
                              className={`quiz-animate-scale-in absolute right-0 z-30 w-48 rounded-xl bg-popover border border-border shadow-xl py-1 text-left text-xs ${
                                openUpwards ? "bottom-9" : "top-9"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onOpenBuilder(quiz.id);
                                }}
                                className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>
                                  {t(
                                    "quiz:dashboard.openInEditor",
                                    "Abrir no editor",
                                  )}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setRenameTarget(quiz);
                                  setRenameValue(quiz.title);
                                }}
                                className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>
                                  {t("quiz:actions.rename", "Renomear")}
                                </span>
                              </button>
                              {can("quiz.create") && (
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(quiz)}
                                  className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>
                                    {t("quiz:actions.duplicate", "Duplicar")}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenHistory(quiz)}
                                className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>
                                  {t(
                                    "quiz:dashboard.sessionHistory",
                                    "Histórico de sessões",
                                  )}
                                </span>
                              </button>
                              {can("results.export") && (
                                <a
                                  href={`/api/quizzes/${quiz.id}/export`}
                                  onClick={() => setOpenMenuId(null)}
                                  className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>
                                    {t(
                                      "quiz:actions.exportJson",
                                      "Exportar JSON",
                                    )}
                                  </span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleArchiveToggle(quiz)}
                                className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                              >
                                {quiz.status === "archived" ? (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>
                                      {t("quiz:actions.activate", "Ativar")}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Archive className="w-3.5 h-3.5" />
                                    <span>
                                      {t(
                                        "quiz:actions.deactivate",
                                        "Desativar",
                                      )}
                                    </span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setDeleteTarget(quiz);
                                }}
                                className="w-full px-3 py-2 hover:bg-destructive/10 text-destructive flex items-center gap-2"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>
                                  {t("quiz:actions.delete", "Excluir")}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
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
                    <button
                      type="button"
                      onClick={() => onOpenBuilder(quiz.id)}
                      className="px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground font-medium"
                    >
                      {t("quiz:actions.edit", "Editar")}
                    </button>
                    {quiz.status === "published" && can("quiz.operate") && (
                      <button
                        type="button"
                        onClick={() => onStartSession(quiz.id)}
                        disabled={count === 0}
                        className="px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-semibold disabled:opacity-40"
                      >
                        {t("quiz:dashboard.start", "Iniciar")}
                      </button>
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
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-border bg-card disabled:opacity-40"
            >
              {t("quiz:dashboard.previous", "Anterior")}
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-border bg-card disabled:opacity-40"
            >
              {t("quiz:dashboard.next", "Próxima")}
            </button>
          </div>
        </div>
      )}

      {/* Create Quiz Modal */}
      {newModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 quiz-animate-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-quiz-title"
        >
          <form
            onSubmit={handleCreateQuiz}
            className="quiz-animate-scale-in w-full max-w-md rounded-2xl bg-card border border-border p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="create-quiz-title"
                className="text-lg font-bold text-foreground"
              >
                {t("quiz:actions.newQuiz", "Novo quiz")}
              </h2>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                aria-label={t("quiz:dashboard.closeAria", "Fechar")}
                className="p-1 rounded-md text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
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
              <button
                type="button"
                onClick={() => {
                  setNewModalOpen(false);
                  importRef.current?.click();
                }}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                {t("quiz:dashboard.orImportJson", "Ou importar JSON")}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground"
                >
                  {t("quiz:actions.cancel", "Cancelar")}
                </button>
                <button
                  type="submit"
                  disabled={creating || !newTitle.trim()}
                  className="quiz-pressable px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
                >
                  {creating
                    ? t("quiz:dashboard.creating", "Criando...")
                    : t("quiz:dashboard.createAndEdit", "Criar e editar")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 quiz-animate-fade"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRenameSubmit}
            className="quiz-animate-scale-in w-full max-w-sm rounded-2xl bg-card border border-border p-6 space-y-4 shadow-2xl"
          >
            <h2 className="text-base font-bold text-foreground">
              {t("quiz:dashboard.renameTitle", "Renomear quiz")}
            </h2>
            <Input
              type="text"
              required
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-border text-xs"
              >
                {t("quiz:actions.cancel", "Cancelar")}
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
              >
                {t("quiz:actions.save", "Salvar")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 quiz-animate-fade"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="quiz-animate-scale-in w-full max-w-md rounded-2xl bg-card border border-border p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-foreground">
              {t("quiz:dashboard.deleteConfirmTitle", 'Excluir "{{title}}"?', {
                title: deleteTarget.title,
              })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t(
                "quiz:dashboard.deleteConfirmDesc",
                "Se o quiz já possuir sessões realizadas, ele será arquivado automaticamente para preservar o histórico de resultados. Caso contrário, será removido permanentemente.",
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-border text-xs"
              >
                {t("quiz:actions.cancel", "Cancelar")}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs font-semibold"
              >
                {t("quiz:dashboard.confirmDelete", "Confirmar exclusão")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session History Modal */}
      {historyTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 quiz-animate-fade"
          role="dialog"
          aria-modal="true"
        >
          <div className="quiz-animate-scale-in w-full max-w-xl rounded-2xl bg-card border border-border p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground">
                {t(
                  "quiz:dashboard.historyTitle",
                  "Histórico de sessões — {{title}}",
                  { title: historyTarget.title },
                )}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {t("quiz:dashboard.close", "Fechar")}
              </button>
            </div>
            {historySessions.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                {t(
                  "quiz:dashboard.noSessionsYet",
                  "Nenhuma sessão executada para este quiz ainda.",
                )}
              </p>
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
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryTarget(null);
                          onOpenResults(s.sessionId, s.quizId);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-medium"
                      >
                        {t("quiz:dashboard.viewResults", "Ver resultados")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
