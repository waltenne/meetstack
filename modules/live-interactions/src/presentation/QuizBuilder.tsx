import type {
  QuizDefinition,
  QuizQuestionType,
  QuizQuestionV2,
  QuizRound,
  QuizValidationIssue,
} from "@meetstack/contracts";
import {
  Button,
  ErrorState,
  Input,
  LoadingState,
  StudioSaveIndicator,
  type StudioSaveState,
} from "@meetstack/ui";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  Keyboard,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Rocket,
  RotateCcw,
  Save,
  Settings,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useEngagementPermissions } from "./EngagementAccess.js";
import { QuestionEditor } from "./QuestionEditor.js";
import { QuestionInspector } from "./QuestionInspector.js";
import { QuestionNavigator } from "./QuestionNavigator.js";
import {
  createQuestion,
  DEFAULT_LAYOUT,
  getLocalQuestionIssues,
  LayoutPrefs,
  makeId,
  QUESTION_TYPE_META,
} from "./quiz-builder-fields.js";
import { quizApi } from "./quiz-client.js";
import { QuizPreviewModal } from "./QuizPreviewModal.js";
import { QuizSettingsPanel } from "./QuizSettingsPanel.js";

interface QuizBuilderProps {
  quizId: string;
  initialCreatedAsDraft?: boolean;
  onBack: () => void;
  onStartSession: (quizId: string) => void;
}

function readLayoutPrefs(): LayoutPrefs {
  if (typeof window === "undefined") return DEFAULT_LAYOUT;
  try {
    const raw = localStorage.getItem("meetstack_quiz_builder_layout");
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<LayoutPrefs>;
    return {
      leftWidth: Math.min(360, Math.max(210, parsed.leftWidth ?? 268)),
      rightWidth: Math.min(400, Math.max(250, parsed.rightWidth ?? 308)),
      leftCollapsed: Boolean(parsed.leftCollapsed),
      rightCollapsed: Boolean(parsed.rightCollapsed),
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function QuizBuilder({
  quizId,
  initialCreatedAsDraft = false,
  onBack,
  onStartSession,
}: QuizBuilderProps) {
  const can = useEngagementPermissions();
  const { t } = useTranslation(["quiz", "common"]);
  const [quiz, setQuiz] = useState<QuizDefinition | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"editor" | "settings">("editor");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftBanner, setDraftBanner] = useState(initialCreatedAsDraft);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [validationIssues, setValidationIssues] = useState<
    QuizValidationIssue[]
  >([]);
  const [typePickerOpen, setTypePickerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [layout, setLayout] = useState<LayoutPrefs>(readLayoutPrefs);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [collapsedRounds, setCollapsedRounds] = useState<Set<string>>(
    new Set(),
  );
  const [openConfigSection, setOpenConfigSection] = useState<
    "timing" | "scoring" | "behavior"
  >("timing");

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optionRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef<QuizDefinition | null>(null);
  const latestVersionRef = useRef<number>(1);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const prev = root.dataset.studioImmersive;
    root.dataset.studioImmersive = "true";
    window.dispatchEvent(
      new CustomEvent("meetstack:studio-immersive", { detail: true }),
    );
    return () => {
      if (prev) root.dataset.studioImmersive = prev;
      else delete root.dataset.studioImmersive;
      window.dispatchEvent(
        new CustomEvent("meetstack:studio-immersive", { detail: false }),
      );
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "meetstack_quiz_builder_layout",
        JSON.stringify(layout),
      );
    }
  }, [layout]);

  useEffect(() => {
    void (async () => {
      try {
        const loaded = await quizApi.getQuiz(quizId);
        if (loaded.questions.length === 0) {
          const initialQ = createQuestion("single_choice", 0, loaded);
          const updated = await quizApi.updateQuiz(quizId, {
            questions: [initialQ],
          });
          setQuiz(updated);
          latestVersionRef.current = updated.version;
          setSelectedId(initialQ.id);
        } else {
          setQuiz(loaded);
          latestVersionRef.current = loaded.version;
          setSelectedId(loaded.questions[0]?.id ?? null);
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : t("quiz:builder.loadError", "Erro ao carregar quiz"),
        );
      }
    })();
  }, [quizId]);

  const persistQuiz = async (target: QuizDefinition) => {
    if (savingRef.current) {
      pendingSaveRef.current = target;
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await quizApi.updateQuiz(target.id, {
        title: target.title,
        description: target.description,
        settings: target.settings,
        rounds: target.rounds,
        questions: target.questions,
        expectedVersion: latestVersionRef.current,
      });
      latestVersionRef.current = saved.version;
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              version: saved.version,
              status: saved.status,
              updatedAt: saved.updatedAt,
              estimatedDurationSeconds: saved.estimatedDurationSeconds,
            }
          : saved,
      );
      setDirty(false);
      setDraftBanner(false);
      setLastSavedAt(new Date().toLocaleTimeString("pt-BR"));
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : t("quiz:builder.saveError", "Erro ao salvar alterações"),
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
      if (pendingSaveRef.current) {
        const queued = pendingSaveRef.current;
        pendingSaveRef.current = null;
        void persistQuiz(queued);
      }
    }
  };

  const scheduleAutosave = (next: QuizDefinition) => {
    setQuiz(next);
    setDirty(true);
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      void persistQuiz(next);
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, []);

  // Global keyboard shortcuts (safe inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (quiz) void persistQuiz(quiz);
        return;
      }

      if (e.key === "Escape") {
        if (typePickerOpen) setTypePickerOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        else if (focusMode) setFocusMode(false);
        return;
      }

      if (inInput) return;

      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "d" &&
        selectedId
      ) {
        e.preventDefault();
        handleDuplicateQuestion(selectedId);
        return;
      }

      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && quiz) {
        e.preventDefault();
        const idx = quiz.questions.findIndex((q) => q.id === selectedId);
        const nextIdx = e.key === "ArrowUp" ? idx - 1 : idx + 1;
        if (nextIdx >= 0 && nextIdx < quiz.questions.length) {
          setSelectedId(quiz.questions[nextIdx]!.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quiz, selectedId, typePickerOpen, shortcutsOpen, focusMode]);

  const startResize = (side: "left" | "right", startX: number) => {
    const initial = side === "left" ? layout.leftWidth : layout.rightWidth;
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      setLayout((prev) => ({
        ...prev,
        ...(side === "left"
          ? { leftWidth: Math.min(360, Math.max(210, initial + delta)) }
          : { rightWidth: Math.min(400, Math.max(250, initial - delta)) }),
      }));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  if (!quiz) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        {error ? (
          <ErrorState title={error} />
        ) : (
          <LoadingState
            label={t("quiz:builder.loading", "Carregando editor de quiz...")}
          />
        )}
      </div>
    );
  }

  const selectedQuestion =
    quiz.questions.find((q) => q.id === selectedId) ??
    quiz.questions[0] ??
    null;

  const totalPendingQuestions = quiz.questions.filter(
    (q) => getLocalQuestionIssues(q).length > 0,
  ).length;

  const updateSelected = (patch: Partial<QuizQuestionV2>) => {
    if (!selectedQuestion) return;
    const nextQuestions = quiz.questions.map((q) =>
      q.id === selectedQuestion.id ? { ...q, ...patch } : q,
    );
    scheduleAutosave({ ...quiz, questions: nextQuestions });
  };

  const handleAddQuestion = (
    type: QuizQuestionType,
    roundId: string | null = null,
  ) => {
    const newQ = createQuestion(type, quiz.questions.length, quiz, roundId);
    scheduleAutosave({ ...quiz, questions: [...quiz.questions, newQ] });
    setSelectedId(newQ.id);
    setTab("editor");
    setTypePickerOpen(false);
    setMobileNavOpen(false);
    setTimeout(() => promptRef.current?.focus(), 40);
  };

  const handleDuplicateQuestion = (qId: string) => {
    const idx = quiz.questions.findIndex((q) => q.id === qId);
    if (idx === -1) return;
    const src = quiz.questions[idx]!;
    const copy: QuizQuestionV2 = {
      ...src,
      id: makeId("q"),
      title: src.title ? `${src.title} (Cópia)` : "",
      options: src.options.map((o) => ({ ...o, id: makeId("opt") })),
      acceptedAnswers: src.acceptedAnswers.map((a) => ({
        ...a,
        id: makeId("ans"),
      })),
    };
    const next = [...quiz.questions];
    next.splice(idx + 1, 0, copy);
    scheduleAutosave({
      ...quiz,
      questions: next.map((q, i) => ({ ...q, position: i })),
    });
    setSelectedId(copy.id);
  };

  const handleDeleteQuestion = (qId: string) => {
    const next = quiz.questions
      .filter((q) => q.id !== qId)
      .map((q, i) => ({ ...q, position: i }));
    scheduleAutosave({ ...quiz, questions: next });
    if (selectedId === qId) {
      setSelectedId(next[0]?.id ?? null);
    }
  };

  const moveQuestion = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= quiz.questions.length || fromIdx === toIdx)
      return;
    const next = [...quiz.questions];
    const [item] = next.splice(fromIdx, 1);
    if (!item) return;
    next.splice(toIdx, 0, item);
    scheduleAutosave({
      ...quiz,
      questions: next.map((q, i) => ({ ...q, position: i })),
    });
  };

  const handleAddRound = () => {
    const newRound: QuizRound = {
      id: makeId("round"),
      title: `Rodada ${quiz.rounds.length + 1}`,
      description: "",
      position: quiz.rounds.length,
      scoreMultiplier: 1,
      showLeaderboardAfter: true,
      showIntroScreen: true,
    };
    scheduleAutosave({ ...quiz, rounds: [...quiz.rounds, newRound] });
  };

  const handleOpenPreview = async () => {
    if (dirty) await persistQuiz(quiz);
    const val = await quizApi.validateQuiz(quiz.id);
    setValidationIssues(val.issues);
    setPreviewOpen(true);
  };

  const handlePublish = async () => {
    if (dirty) await persistQuiz(quiz);
    const val = await quizApi.validateQuiz(quiz.id);
    setValidationIssues(val.issues);
    if (!val.valid) {
      setPreviewOpen(true);
      return;
    }
    const published = await quizApi.publishQuiz(quiz.id);
    setQuiz(published);
  };

  const handleStartSessionClick = async () => {
    if (dirty) await persistQuiz(quiz);
    const val = await quizApi.validateQuiz(quiz.id);
    setValidationIssues(val.issues);
    if (!val.valid) {
      setPreviewOpen(true);
      return;
    }
    onStartSession(quiz.id);
  };

  const handleBackClick = async () => {
    if (dirty) {
      await persistQuiz(quiz);
    }
    onBack();
  };

  const filteredQuestions = navSearch.trim()
    ? quiz.questions.filter((q) =>
        (q.title || QUESTION_TYPE_META[q.type].label)
          .toLowerCase()
          .includes(navSearch.trim().toLowerCase()),
      )
    : quiz.questions;

  const showLeft = !focusMode && !layout.leftCollapsed;
  const showRight = !focusMode && !layout.rightCollapsed;
  const studioSaveState: StudioSaveState = error
    ? "error"
    : saving
      ? "saving"
      : dirty
        ? "pending"
        : "saved";

  return (
    <div
      data-testid="quiz-studio"
      className="flex flex-col h-screen min-h-0 bg-background"
    >
      {/* Redesigned Single-Row Top Toolbar */}
      <header className="px-3 sm:px-4 py-2 border-b border-border bg-card flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 shrink-0">
        {/* Group 1: Navigation & Document Identity */}
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            type="button"
            onClick={handleBackClick}
            className="h-auto items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {t("quiz:breadcrumbs.quizzes", "Quizzes")}
            </span>
          </Button>
          <span className="text-muted-foreground/50">/</span>
          <Input
            type="text"
            value={quiz.title}
            onChange={(e) =>
              scheduleAutosave({ ...quiz, title: e.target.value })
            }
            aria-label={t("quiz:builder.quizTitleAria", "Título do quiz")}
            className="font-semibold text-sm text-foreground bg-transparent border border-transparent hover:border-border focus:border-ring rounded-md px-2 py-1 min-w-[140px] max-w-[240px] truncate"
          />
          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-muted text-muted-foreground border border-border shrink-0">
            {quiz.status === "published"
              ? t("quiz:status.published", "Publicado")
              : quiz.status === "archived"
                ? t("quiz:status.archived", "Arquivado")
                : t("quiz:status.draft", "Rascunho")}
          </span>

          {/* Group 2: Document Sync Status */}
          <StudioSaveIndicator
            saveState={studioSaveState}
            saveLabels={{
              saved: lastSavedAt
                ? t("quiz:builder.savedAt", "Salvo {{time}}", {
                    time: lastSavedAt,
                  })
                : t("quiz:builder.saved", "Salvo"),
            }}
            className="pl-1"
          />
        </div>

        {/* Group 3: Internal Mode Switcher */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted/70 border border-border">
          <Button
            variant="ghost"
            type="button"
            onClick={() => setTab("editor")}
            className={`h-auto px-2.5 py-1 rounded-md text-xs font-medium ${
              tab === "editor"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("quiz:builder.tabEditor", "Editor")}
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={() => setTab("settings")}
            className={`h-auto items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
              tab === "settings"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Settings className="w-3 h-3" />
            <span>{t("quiz:breadcrumbs.settings", "Configurações")}</span>
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={handleOpenPreview}
            className="h-auto items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Eye className="w-3 h-3" />
            <span>{t("quiz:actions.preview", "Visualizar")}</span>
          </Button>
        </div>

        {/* Group 4: Operational Actions & Panel Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {tab === "editor" && (
            <div className="hidden lg:flex items-center gap-1 mr-1">
              <Button
                variant="ghost"
                type="button"
                onClick={() =>
                  setLayout((p) => ({ ...p, leftCollapsed: !p.leftCollapsed }))
                }
                title="Alternar navegador de perguntas"
                className="h-auto p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                {layout.leftCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() =>
                  setLayout((p) => ({
                    ...p,
                    rightCollapsed: !p.rightCollapsed,
                  }))
                }
                title="Alternar inspector"
                className="h-auto p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                {layout.rightCollapsed ? (
                  <PanelRightOpen className="w-4 h-4" />
                ) : (
                  <PanelRightClose className="w-4 h-4" />
                )}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => setFocusMode((f) => !f)}
                title={focusMode ? "Sair do modo foco" : "Modo foco"}
                className={`h-auto p-1.5 rounded-md ${
                  focusMode
                    ? "bg-primary/15 text-primary"
                    : "hover:bg-muted text-muted-foreground"
                }`}
              >
                {focusMode ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </Button>
              <Button
                variant="ghost"
                type="button"
                onClick={() => setLayout(DEFAULT_LAYOUT)}
                title="Restaurar layout padrão"
                className="h-auto p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            type="button"
            onClick={() => setShortcutsOpen((s) => !s)}
            aria-label="Atalhos de teclado"
            title="Atalhos de teclado"
            className="h-auto p-1.5 rounded-md hover:bg-muted text-muted-foreground hidden sm:inline-flex"
          >
            <Keyboard className="w-4 h-4" />
          </Button>

          <Button
            variant="outline"
            type="button"
            onClick={() => persistQuiz(quiz)}
            disabled={saving}
            title="Salvar (Ctrl+S)"
            className="h-auto items-center gap-1 px-2.5 py-1.5 rounded-lg bg-background hover:bg-muted text-xs font-medium text-foreground"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {t("quiz:actions.save", "Salvar")}
            </span>
          </Button>

          <Button
            variant="outline"
            type="button"
            onClick={handlePublish}
            className="h-auto quiz-pressable items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-xs font-semibold text-foreground border border-border"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>{t("quiz:actions.publish", "Publicar")}</span>
          </Button>

          {can("quiz.operate") && (
            <Button
              variant="primary"
              type="button"
              onClick={handleStartSessionClick}
              className="h-auto quiz-pressable items-center gap-1.5 px-3 py-1.5 rounded-lg hover:opacity-90 text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t("quiz:actions.startSession", "Iniciar sessão")}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Draft & Validation Sub-bar */}
      {(draftBanner || totalPendingQuestions > 0 || error) && (
        <div className="px-4 py-1.5 border-b border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            {draftBanner && (
              <span className="text-muted-foreground">
                Quiz criado como{" "}
                <strong className="text-foreground">rascunho</strong>. Preencha
                o enunciado e as alternativas para publicar.
              </span>
            )}
            {totalPendingQuestions > 0 && (
              <Button
                variant="ghost"
                type="button"
                onClick={handleOpenPreview}
                className="h-auto px-0 py-0 items-center gap-1.5 text-amber-500 font-medium hover:underline"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>
                  {totalPendingQuestions} pergunta(s) precisam de atenção
                </span>
              </Button>
            )}
            {error && <span className="text-destructive">{error}</span>}
          </div>
          {tab === "editor" && (
            <Button
              variant="outline"
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="h-auto lg:hidden px-2.5 py-1 rounded-md bg-card font-medium"
            >
              {mobileNavOpen
                ? "Ocultar lista"
                : `Perguntas (${quiz.questions.length})`}
            </Button>
          )}
        </div>
      )}

      {shortcutsOpen && (
        <div className="quiz-animate-scale-in px-4 py-2.5 border-b border-border bg-card text-xs flex flex-wrap items-center gap-4 text-muted-foreground">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
              Ctrl/Cmd + S
            </kbd>{" "}
            Salvar
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
              Ctrl/Cmd + D
            </kbd>{" "}
            Duplicar pergunta
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
              Alt + ↑/↓
            </kbd>{" "}
            Navegar perguntas
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
              Enter
            </kbd>{" "}
            Nova alternativa
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border text-foreground">
              Esc
            </kbd>{" "}
            Sair do foco / fechar
          </span>
        </div>
      )}

      {tab === "settings" ? (
        <div className="flex-1 overflow-y-auto">
          <QuizSettingsPanel
            title={quiz.title}
            description={quiz.description ?? ""}
            settings={quiz.settings}
            onChangeMeta={(patch) => scheduleAutosave({ ...quiz, ...patch })}
            onChangeSettings={(patch) =>
              scheduleAutosave({
                ...quiz,
                settings: { ...quiz.settings, ...patch },
              })
            }
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Left Resizable Question Navigator */}
          {(showLeft || mobileNavOpen) && (
            <QuestionNavigator
              layout={layout}
              quiz={quiz}
              handleAddRound={handleAddRound}
              setTypePickerOpen={setTypePickerOpen}
              typePickerOpen={typePickerOpen}
              handleAddQuestion={handleAddQuestion}
              navSearch={navSearch}
              setNavSearch={setNavSearch}
              collapsedRounds={collapsedRounds}
              setCollapsedRounds={setCollapsedRounds}
              scheduleAutosave={scheduleAutosave}
              filteredQuestions={filteredQuestions}
              selectedQuestion={selectedQuestion}
              setDragIndex={setDragIndex}
              dragIndex={dragIndex}
              moveQuestion={moveQuestion}
              setSelectedId={setSelectedId}
              setMobileNavOpen={setMobileNavOpen}
              handleDuplicateQuestion={handleDuplicateQuestion}
              handleDeleteQuestion={handleDeleteQuestion}
              startResize={startResize}
            />
          )}

          {/* Center Panel: Flexible Question Editor */}
          <QuestionEditor
            selectedQuestion={selectedQuestion}
            updateSelected={updateSelected}
            quiz={quiz}
            promptRef={promptRef}
            optionRefs={optionRefs}
          />

          {/* Right Resizable Contextual Inspector */}
          {showRight && (
            <QuestionInspector
              layout={layout}
              startResize={startResize}
              selectedQuestion={selectedQuestion}
              updateSelected={updateSelected}
              quiz={quiz}
              setOpenConfigSection={setOpenConfigSection}
              openConfigSection={openConfigSection}
            />
          )}
        </div>
      )}

      {previewOpen && (
        <QuizPreviewModal
          quiz={quiz}
          issues={validationIssues}
          onClose={() => setPreviewOpen(false)}
          onJumpToQuestion={(qId) => {
            setTab("editor");
            setSelectedId(qId);
          }}
          onPublish={handlePublish}
        />
      )}
    </div>
  );
}
