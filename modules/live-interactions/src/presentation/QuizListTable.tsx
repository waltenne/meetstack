import type { QuizDefinition } from "@meetstack/contracts";
import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@meetstack/ui";
import {
  Archive,
  Copy,
  Download,
  Edit3,
  Eye,
  History,
  MoreVertical,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  STATUS_BADGE,
  formatDate,
  formatDuration,
} from "./quiz-list-format.js";
export function QuizListTable({
  quizzes,
  selectedIds,
  toggleSelectAll,
  scorableCount,
  toggleSelect,
  onOpenBuilder,
  can,
  onStartSession,
  handleArchiveToggle,
  setOpenMenuId,
  openMenuId,
  setRenameTarget,
  setRenameValue,
  handleDuplicate,
  handleOpenHistory,
  setDeleteTarget,
}: {
  quizzes: QuizDefinition[];
  selectedIds: Set<string>;
  toggleSelectAll: () => void;
  scorableCount: (q: QuizDefinition) => number;
  toggleSelect: (id: string) => void;
  onOpenBuilder: (quizId: string, createdAsDraft?: boolean) => void;
  can: (key: import("@meetstack/contracts").PermissionKey) => boolean;
  onStartSession: (quizId: string) => void;
  handleArchiveToggle: (quiz: QuizDefinition) => Promise<void>;
  setOpenMenuId: React.Dispatch<React.SetStateAction<string | null>>;
  openMenuId: string | null;
  setRenameTarget: (quiz: QuizDefinition) => void;
  setRenameValue: React.Dispatch<React.SetStateAction<string>>;
  handleDuplicate: (quiz: QuizDefinition) => Promise<void>;
  handleOpenHistory: (quiz: QuizDefinition) => Promise<void>;
  setDeleteTarget: (quiz: QuizDefinition) => void;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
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
                    quizzes.length > 0 && selectedIds.size === quizzes.length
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
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => onOpenBuilder(quiz.id)}
                      className="h-auto p-0 block text-left group"
                    >
                      <div className="font-semibold text-foreground group-hover:text-primary transition-colors">
                        {quiz.title}
                      </div>
                      {quiz.description && (
                        <div className="text-xs text-muted-foreground line-clamp-1 max-w-xs">
                          {quiz.description}
                        </div>
                      )}
                    </Button>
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
                      {quiz.status === "published" && can("quiz.operate") ? (
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() => onStartSession(quiz.id)}
                          disabled={count === 0}
                          className="h-auto quiz-pressable items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold disabled:opacity-40"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {t("quiz:dashboard.start", "Iniciar")}
                          </span>
                        </Button>
                      ) : quiz.status === "draft" ? (
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() => onOpenBuilder(quiz.id)}
                          className="h-auto quiz-pressable items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-medium"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {t("quiz:dashboard.continue", "Continuar")}
                          </span>
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() => handleArchiveToggle(quiz)}
                          className="h-auto quiz-pressable items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-medium"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {t("quiz:actions.activate", "Ativar")}
                          </span>
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() =>
                          setOpenMenuId(openMenuId === quiz.id ? null : quiz.id)
                        }
                        aria-label={t(
                          "quiz:dashboard.moreActionsAria",
                          "Mais ações",
                        )}
                        className="h-auto p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>

                      {openMenuId === quiz.id && (
                        <div
                          className={`quiz-animate-scale-in absolute right-0 z-30 w-48 rounded-xl bg-popover border border-border shadow-xl py-1 text-left text-xs ${
                            openUpwards ? "bottom-9" : "top-9"
                          }`}
                        >
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onOpenBuilder(quiz.id);
                            }}
                            className="h-auto w-full justify-start px-3 py-2 hover:bg-muted flex items-center gap-2"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {t(
                                "quiz:dashboard.openInEditor",
                                "Abrir no editor",
                              )}
                            </span>
                          </Button>
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setRenameTarget(quiz);
                              setRenameValue(quiz.title);
                            }}
                            className="h-auto w-full justify-start px-3 py-2 hover:bg-muted flex items-center gap-2"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t("quiz:actions.rename", "Renomear")}</span>
                          </Button>
                          {can("quiz.create") && (
                            <Button
                              variant="ghost"
                              type="button"
                              onClick={() => handleDuplicate(quiz)}
                              className="h-auto w-full justify-start px-3 py-2 hover:bg-muted flex items-center gap-2"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>
                                {t("quiz:actions.duplicate", "Duplicar")}
                              </span>
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => handleOpenHistory(quiz)}
                            className="h-auto w-full justify-start px-3 py-2 hover:bg-muted flex items-center gap-2"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>
                              {t(
                                "quiz:dashboard.sessionHistory",
                                "Histórico de sessões",
                              )}
                            </span>
                          </Button>
                          {can("results.export") && (
                            <a
                              href={`/api/quizzes/${quiz.id}/export`}
                              onClick={() => setOpenMenuId(null)}
                              className="w-full px-3 py-2 hover:bg-muted flex items-center gap-2"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {t("quiz:actions.exportJson", "Exportar JSON")}
                              </span>
                            </a>
                          )}
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => handleArchiveToggle(quiz)}
                            className="h-auto w-full justify-start px-3 py-2 hover:bg-muted flex items-center gap-2"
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
                                  {t("quiz:actions.deactivate", "Desativar")}
                                </span>
                              </>
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteTarget(quiz);
                            }}
                            className="h-auto w-full justify-start px-3 py-2 hover:bg-destructive/10 text-destructive flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t("quiz:actions.delete", "Excluir")}</span>
                          </Button>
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
  );
}
