import { useEngagementPermissions } from "./EngagementAccess.js";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Save,
  Eye,
  Rocket,
  Play,
  Plus,
  Copy,
  Trash2,
  GripVertical,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Layers,
  Settings,
  ListChecks,
  CheckSquare,
  ToggleLeft,
  Type,
  Monitor,
  ArrowUp,
  ArrowDown,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Maximize2,
  Minimize2,
  Keyboard,
  Search,
  RotateCcw,
} from "lucide-react";
import type {
  QuizDefinition,
  QuizQuestionType,
  QuizQuestionV2,
  QuizRound,
  QuizScoringMode,
  QuizValidationIssue,
} from "@meetstack/contracts";
import { quizApi } from "./quiz-client.js";
import { QuizSettingsPanel } from "./QuizSettingsPanel.js";
import { QuizPreviewModal } from "./QuizPreviewModal.js";
import { StudioSaveIndicator, type StudioSaveState, Select } from "@meetstack/ui";

interface QuizBuilderProps {
  quizId: string;
  initialCreatedAsDraft?: boolean;
  onBack: () => void;
  onStartSession: (quizId: string) => void;
}

const QUESTION_TYPE_META: Record<
  QuizQuestionType,
  {
    labelKey: string;
    label: string;
    descKey: string;
    description: string;
    icon: typeof ListChecks;
    scorable: boolean;
  }
> = {
  single_choice: {
    labelKey: "quiz:questionTypes.single_choice",
    label: "Escolha única",
    descKey: "quiz:builder.typeDescSingle",
    description: "Participante escolhe 1 alternativa correta",
    icon: ListChecks,
    scorable: true,
  },
  multiple_choice: {
    labelKey: "quiz:questionTypes.multiple_choice",
    label: "Múltipla escolha",
    descKey: "quiz:builder.typeDescMultiple",
    description: "1 ou mais alternativas corretas",
    icon: CheckSquare,
    scorable: true,
  },
  true_false: {
    labelKey: "quiz:questionTypes.true_false",
    label: "Verdadeiro ou falso",
    descKey: "quiz:builder.typeDescTrueFalse",
    description: "Duas alternativas predefinidas (Verdadeiro / Falso)",
    icon: ToggleLeft,
    scorable: true,
  },
  type_answer: {
    labelKey: "quiz:questionTypes.type_answer",
    label: "Resposta digitada",
    descKey: "quiz:builder.typeDescTypeAnswer",
    description: "Texto curto com normalização e correção manual",
    icon: Type,
    scorable: true,
  },
  welcome_screen: {
    labelKey: "quiz:questionTypes.welcome_screen",
    label: "Tela de boas-vindas",
    descKey: "quiz:builder.typeDescWelcome",
    description: "Abertura informativa sem pontuação",
    icon: Monitor,
    scorable: false,
  },
  round_separator: {
    labelKey: "quiz:questionTypes.round_separator",
    label: "Separador de rodada",
    descKey: "quiz:builder.typeDescRound",
    description: "Introdução visual de uma nova rodada",
    icon: Layers,
    scorable: false,
  },
  info_screen: {
    labelKey: "quiz:questionTypes.info_screen",
    label: "Tela informativa",
    descKey: "quiz:builder.typeDescInfo",
    description: "Slide explicativo intermediário",
    icon: Monitor,
    scorable: false,
  },
  leaderboard_screen: {
    labelKey: "quiz:questionTypes.leaderboard_screen",
    label: "Ranking intermediário",
    descKey: "quiz:builder.typeDescLeaderboard",
    description: "Exibe o placar parcial",
    icon: Monitor,
    scorable: false,
  },
  podium_screen: {
    labelKey: "quiz:questionTypes.podium_screen",
    label: "Pódio final",
    descKey: "quiz:builder.typeDescPodium",
    description: "Destaca os 3 primeiros colocados",
    icon: Monitor,
    scorable: false,
  },
  closing_screen: {
    labelKey: "quiz:questionTypes.closing_screen",
    label: "Tela de encerramento",
    descKey: "quiz:builder.typeDescClosing",
    description: "Mensagem final para a audiência",
    icon: Monitor,
    scorable: false,
  },
};

const TIME_PRESETS = [10, 20, 30, 60] as const;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const PICKER_QUESTION_TYPES: QuizQuestionType[] = [
  "single_choice",
  "multiple_choice",
  "true_false",
  "type_answer",
];

function createQuestion(
  type: QuizQuestionType,
  position: number,
  quiz: QuizDefinition,
  roundId: string | null = null,
): QuizQuestionV2 {
  const isChoice = type === "single_choice" || type === "multiple_choice";
  return {
    id: makeId("q"),
    roundId,
    type,
    title: "",
    description: "",
    imageUrl: null,
    position,
    timeLimitSeconds: QUESTION_TYPE_META[type].scorable
      ? quiz.settings.defaultTimeLimitSeconds
      : null,
    scoringMode: QUESTION_TYPE_META[type].scorable
      ? quiz.settings.defaultScoringMode
      : "none",
    maxPoints: quiz.settings.defaultMaxPoints,
    minPoints: quiz.settings.defaultMinPoints,
    scoreMultiplier: 1,
    explanation: "",
    options:
      type === "true_false"
        ? [
            {
              id: makeId("opt"),
              content: "Verdadeiro",
              position: 0,
              isCorrect: true,
            },
            {
              id: makeId("opt"),
              content: "Falso",
              position: 1,
              isCorrect: false,
            },
          ]
        : isChoice
          ? [
              { id: makeId("opt"), content: "", position: 0, isCorrect: true },
              { id: makeId("opt"), content: "", position: 1, isCorrect: false },
            ]
          : [],
    acceptedAnswers:
      type === "type_answer"
        ? [{ id: makeId("ans"), answer: "", isPrimary: true }]
        : [],
    normalization: {
      caseInsensitive: true,
      trimWhitespace: true,
      ignoreAccents: true,
      ignorePunctuation: false,
    },
    settings: {
      randomizeOptions: quiz.settings.randomizeOptions,
      partialScoring: quiz.settings.defaultScoringMode === "partial",
      showExplanation: true,
      showResults: true,
      showCorrectAnswer: true,
      showLeaderboardAfter: false,
      autoCloseOnAllAnswered: quiz.settings.autoCloseOnAllAnswered,
      autoAdvance: quiz.settings.autoAdvance,
      manualReviewRequired: false,
    },
  };
}

function getLocalQuestionIssues(q: QuizQuestionV2): string[] {
  const errs: string[] = [];
  if (!q.title.trim()) errs.push("Informe o enunciado da pergunta.");
  if (!QUESTION_TYPE_META[q.type].scorable) return errs;

  if (
    q.type === "single_choice" ||
    q.type === "multiple_choice" ||
    q.type === "true_false"
  ) {
    if (q.options.length < 2)
      errs.push("Adicione pelo menos duas alternativas.");
    if (q.options.some((o) => !o.content.trim()))
      errs.push("Preencha todas as alternativas.");
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (
      (q.type === "single_choice" || q.type === "true_false") &&
      correct !== 1
    )
      errs.push("Selecione exatamente 1 alternativa correta.");
    if (q.type === "multiple_choice" && correct < 1)
      errs.push("Selecione ao menos 1 alternativa correta.");
  }
  if (q.type === "type_answer") {
    if (
      q.acceptedAnswers.filter((a) => a.answer.trim()).length === 0 &&
      !q.settings.manualReviewRequired
    ) {
      errs.push("Informe ao menos 1 resposta aceita.");
    }
  }
  return errs;
}

interface LayoutPrefs {
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

const DEFAULT_LAYOUT: LayoutPrefs = {
  leftWidth: 268,
  rightWidth: 308,
  leftCollapsed: false,
  rightCollapsed: false,
};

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

function InspectorSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="space-y-0.5 min-w-0">
        <div className="text-xs font-medium text-foreground">{label}</div>
        {description && (
          <div className="text-[11px] text-muted-foreground leading-snug">
            {description}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors mt-0.5 ${
          checked ? "bg-primary" : "bg-muted"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-background shadow transition-transform ${
            checked ? "translate-x-3.5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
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
        {error || t("quiz:builder.loading", "Carregando editor de quiz...")}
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
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {t("quiz:breadcrumbs.quizzes", "Quizzes")}
            </span>
          </button>
          <span className="text-muted-foreground/50">/</span>
          <input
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
          <button
            type="button"
            onClick={() => setTab("editor")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "editor"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("quiz:builder.tabEditor", "Editor")}
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === "settings"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Settings className="w-3 h-3" />
            <span>{t("quiz:breadcrumbs.settings", "Configurações")}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenPreview}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Eye className="w-3 h-3" />
            <span>{t("quiz:actions.preview", "Visualizar")}</span>
          </button>
        </div>

        {/* Group 4: Operational Actions & Panel Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {tab === "editor" && (
            <div className="hidden lg:flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={() =>
                  setLayout((p) => ({ ...p, leftCollapsed: !p.leftCollapsed }))
                }
                title="Alternar navegador de perguntas"
                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                {layout.leftCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setLayout((p) => ({
                    ...p,
                    rightCollapsed: !p.rightCollapsed,
                  }))
                }
                title="Alternar inspector"
                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                {layout.rightCollapsed ? (
                  <PanelRightOpen className="w-4 h-4" />
                ) : (
                  <PanelRightClose className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setFocusMode((f) => !f)}
                title={focusMode ? "Sair do modo foco" : "Modo foco"}
                className={`p-1.5 rounded-md ${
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
              </button>
              <button
                type="button"
                onClick={() => setLayout(DEFAULT_LAYOUT)}
                title="Restaurar layout padrão"
                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShortcutsOpen((s) => !s)}
            aria-label="Atalhos de teclado"
            title="Atalhos de teclado"
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hidden sm:inline-flex"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => persistQuiz(quiz)}
            disabled={saving}
            title="Salvar (Ctrl+S)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {t("quiz:actions.save", "Salvar")}
            </span>
          </button>

          <button
            type="button"
            onClick={handlePublish}
            className="quiz-pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-xs font-semibold text-foreground border border-border"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>{t("quiz:actions.publish", "Publicar")}</span>
          </button>

          {can("quiz.operate") && (
            <button
              type="button"
              onClick={handleStartSessionClick}
              className="quiz-pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t("quiz:actions.startSession", "Iniciar sessão")}</span>
            </button>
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
              <button
                type="button"
                onClick={handleOpenPreview}
                className="inline-flex items-center gap-1.5 text-amber-500 font-medium hover:underline"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>
                  {totalPendingQuestions} pergunta(s) precisam de atenção
                </span>
              </button>
            )}
            {error && <span className="text-destructive">{error}</span>}
          </div>
          {tab === "editor" && (
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="lg:hidden px-2.5 py-1 rounded-md bg-card border border-border font-medium"
            >
              {mobileNavOpen
                ? "Ocultar lista"
                : `Perguntas (${quiz.questions.length})`}
            </button>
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
            <aside
              style={{
                width:
                  typeof window !== "undefined" && window.innerWidth >= 1024
                    ? `${layout.leftWidth}px`
                    : undefined,
              }}
              className="w-full lg:shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-card flex flex-col min-h-0 max-h-72 lg:max-h-none relative"
            >
              <div className="p-3 border-b border-border flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  {t("quiz:builder.questionsCount", "Perguntas ({{count}})", {
                    count: quiz.questions.length,
                  })}
                </span>
                <div className="flex items-center gap-1 relative">
                  <button
                    type="button"
                    onClick={handleAddRound}
                    className="px-2 py-1 rounded-md border border-border text-[11px] hover:bg-muted"
                  >
                    {t("quiz:builder.addRound", "+ Rodada")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypePickerOpen((o) => !o)}
                    className="quiz-pressable inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t("quiz:builder.addQuestion", "Adicionar")}</span>
                  </button>

                  {typePickerOpen && (
                    <div className="quiz-animate-scale-in absolute left-0 lg:left-auto lg:right-0 top-9 z-40 w-72 rounded-xl bg-popover border border-border shadow-2xl p-2 space-y-1">
                      <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {t("quiz:builder.questionType", "Tipo de pergunta")}
                      </div>
                      {PICKER_QUESTION_TYPES.map((typeKey) => {
                        const meta = QUESTION_TYPE_META[typeKey];
                        const Icon = meta.icon;
                        return (
                          <button
                            key={typeKey}
                            type="button"
                            onClick={() => handleAddQuestion(typeKey)}
                            className="w-full p-2 rounded-lg hover:bg-muted text-left flex items-start gap-2.5 transition-colors"
                          >
                            <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-foreground">
                                {t(meta.labelKey, meta.label)}
                              </div>
                              <div className="text-[11px] text-muted-foreground leading-tight">
                                {t(meta.descKey, meta.description)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {quiz.questions.length > 6 && (
                <div className="px-2.5 pt-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={navSearch}
                      onChange={(e) => setNavSearch(e.target.value)}
                      placeholder="Filtrar perguntas..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-background border border-border text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {quiz.rounds.length > 0 && (
                  <div className="space-y-1 pb-2 border-b border-border">
                    {quiz.rounds.map((r) => {
                      const collapsed = collapsedRounds.has(r.id);
                      return (
                        <div
                          key={r.id}
                          className="px-2.5 py-1.5 rounded-lg bg-muted/50 border border-border text-xs flex items-center justify-between"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedRounds((prev) => {
                                const n = new Set(prev);
                                if (n.has(r.id)) n.delete(r.id);
                                else n.add(r.id);
                                return n;
                              })
                            }
                            className="font-semibold text-foreground flex items-center gap-1.5 min-w-0"
                          >
                            <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="truncate">{r.title}</span>
                            <span className="text-[11px] text-muted-foreground shrink-0">
                              {r.scoreMultiplier}x
                            </span>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleAddQuestion("single_choice", r.id)
                              }
                              title="Adicionar pergunta nesta rodada"
                              className="p-1 hover:bg-muted rounded"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                scheduleAutosave({
                                  ...quiz,
                                  rounds: quiz.rounds.filter(
                                    (x) => x.id !== r.id,
                                  ),
                                  questions: quiz.questions.map((q) =>
                                    q.roundId === r.id
                                      ? { ...q, roundId: null }
                                      : q,
                                  ),
                                })
                              }
                              title="Remover rodada"
                              className="p-1 hover:text-destructive rounded"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                            {collapsed ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronUp className="w-3 h-3" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {filteredQuestions.map((q) => {
                  const qIdx = quiz.questions.findIndex((x) => x.id === q.id);
                  const meta = QUESTION_TYPE_META[q.type];
                  const Icon = meta.icon;
                  const qIssues = getLocalQuestionIssues(q);
                  const isSelected = selectedQuestion?.id === q.id;
                  if (q.roundId && collapsedRounds.has(q.roundId)) return null;

                  return (
                    <div
                      key={q.id}
                      role="button"
                      aria-current={isSelected ? "true" : undefined}
                      draggable
                      onDragStart={() => setDragIndex(qIdx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) moveQuestion(dragIndex, qIdx);
                        setDragIndex(null);
                      }}
                      onClick={() => {
                        setSelectedId(q.id);
                        setMobileNavOpen(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(q.id);
                          setMobileNavOpen(false);
                        }
                      }}
                      tabIndex={0}
                      className={`group px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-primary/10 border-primary/50"
                          : "bg-background border-border/80 hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground min-w-0">
                          <GripVertical className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                          <span className="tabular-nums text-muted-foreground shrink-0">
                            {qIdx + 1}.
                          </span>
                          <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">
                            {q.title.trim() || "Sem enunciado"}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {meta.scorable && q.timeLimitSeconds && (
                            <span className="text-[10px] tabular-nums text-muted-foreground">
                              {q.timeLimitSeconds}s
                            </span>
                          )}
                          <span
                            className={`w-2 h-2 rounded-full ${
                              qIssues.length === 0
                                ? "bg-emerald-500"
                                : "bg-amber-500"
                            }`}
                            title={qIssues.length === 0 ? "Válida" : qIssues[0]}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-0.5 mt-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQuestion(qIdx, qIdx - 1);
                          }}
                          disabled={qIdx === 0}
                          aria-label="Mover para cima"
                          className="p-0.5 hover:bg-muted rounded disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQuestion(qIdx, qIdx + 1);
                          }}
                          disabled={qIdx === quiz.questions.length - 1}
                          aria-label="Mover para baixo"
                          className="p-0.5 hover:bg-muted rounded disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateQuestion(q.id);
                          }}
                          aria-label="Duplicar pergunta"
                          className="p-0.5 hover:bg-muted rounded"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteQuestion(q.id);
                          }}
                          aria-label="Excluir pergunta"
                          className="p-0.5 hover:text-destructive rounded"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Resize Handle */}
              <div
                role="separator"
                aria-orientation="vertical"
                onMouseDown={(e) => startResize("left", e.clientX)}
                className="hidden lg:block absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40 transition-colors"
              />
            </aside>
          )}

          {/* Center Panel: Flexible Question Editor */}
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8">
            {!selectedQuestion ? (
              <div className="text-center py-12 text-sm text-muted-foreground">
                Selecione ou adicione uma pergunta para editar.
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-6 quiz-animate-fade">
                {/* 1. Type & Round Selector */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={selectedQuestion.type}
                      aria-label="Tipo de item"
                      onChange={(e) => {
                        const nextType = e.target.value as QuizQuestionType;
                        const isChoice =
                          nextType === "single_choice" ||
                          nextType === "multiple_choice";
                        updateSelected({
                          type: nextType,
                          options:
                            isChoice && selectedQuestion.options.length < 2
                              ? [
                                  {
                                    id: makeId("opt"),
                                    content: "",
                                    position: 0,
                                    isCorrect: true,
                                  },
                                  {
                                    id: makeId("opt"),
                                    content: "",
                                    position: 1,
                                    isCorrect: false,
                                  },
                                ]
                              : selectedQuestion.options,
                          acceptedAnswers:
                            nextType === "type_answer" &&
                            selectedQuestion.acceptedAnswers.length === 0
                              ? [
                                  {
                                    id: makeId("ans"),
                                    answer: "",
                                    isPrimary: true,
                                  },
                                ]
                              : selectedQuestion.acceptedAnswers,
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold text-foreground"
                    >
                      {PICKER_QUESTION_TYPES.map((k) => (
                        <option key={k} value={k}>
                          {t(
                            QUESTION_TYPE_META[k].labelKey,
                            QUESTION_TYPE_META[k].label,
                          )}
                        </option>
                      ))}
                    </Select>

                    {quiz.rounds.length > 0 && (
                      <Select
                        value={selectedQuestion.roundId ?? ""}
                        aria-label="Rodada"
                        onChange={(e) =>
                          updateSelected({
                            roundId: e.target.value || null,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-card border border-border text-xs text-foreground"
                      >
                        <option value="">Sem rodada</option>
                        {quiz.rounds.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} ({r.scoreMultiplier}x)
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>

                  <span className="text-xs text-muted-foreground">
                    {t(
                      QUESTION_TYPE_META[selectedQuestion.type].descKey,
                      QUESTION_TYPE_META[selectedQuestion.type].description,
                    )}
                  </span>
                </div>

                {/* 2. Prominent Prompt */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("quiz:builder.promptLabel", "Enunciado / Título")}
                  </label>
                  <textarea
                    ref={promptRef}
                    rows={2}
                    value={selectedQuestion.title}
                    onChange={(e) => updateSelected({ title: e.target.value })}
                    placeholder={t(
                      "quiz:builder.promptPlaceholder",
                      "Digite o enunciado da pergunta...",
                    )}
                    className="w-full px-4 py-3 rounded-xl bg-card border border-border text-base sm:text-lg font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  {!selectedQuestion.title.trim() && (
                    <p className="text-xs text-amber-500">
                      {t(
                        "quiz:builder.promptRequired",
                        "Informe o enunciado para validar esta pergunta.",
                      )}
                    </p>
                  )}
                </div>

                {/* 3. Optional Description & Image */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">
                      Descrição complementar (opcional)
                    </label>
                    <input
                      type="text"
                      value={selectedQuestion.description ?? ""}
                      onChange={(e) =>
                        updateSelected({ description: e.target.value })
                      }
                      placeholder="Contexto adicional..."
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">
                      URL de imagem (opcional)
                    </label>
                    <input
                      type="url"
                      value={selectedQuestion.imageUrl ?? ""}
                      onChange={(e) =>
                        updateSelected({ imageUrl: e.target.value || null })
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border text-sm"
                    />
                  </div>
                </div>

                {selectedQuestion.imageUrl && (
                  <div className="rounded-xl border border-border bg-card p-2 flex items-center justify-between gap-3">
                    <img
                      src={selectedQuestion.imageUrl}
                      alt={
                        selectedQuestion.title || "Pré-visualização da imagem"
                      }
                      className="h-24 w-auto rounded-lg object-contain bg-background"
                    />
                    <button
                      type="button"
                      onClick={() => updateSelected({ imageUrl: null })}
                      className="px-2.5 py-1 rounded-md border border-border text-xs text-muted-foreground hover:text-destructive"
                    >
                      Remover imagem
                    </button>
                  </div>
                )}

                {/* 4. Options Editor (Enter adds & focuses next option) */}
                {(selectedQuestion.type === "single_choice" ||
                  selectedQuestion.type === "multiple_choice" ||
                  selectedQuestion.type === "true_false") && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Alternativas (
                        {selectedQuestion.type === "true_false"
                          ? "verdadeiro ou falso"
                          : selectedQuestion.type === "single_choice"
                            ? "escolha única"
                            : "múltipla escolha"}
                        )
                      </span>
                      {selectedQuestion.type !== "true_false" && (
                        <button
                          type="button"
                          onClick={() => {
                            const newOptId = makeId("opt");
                            updateSelected({
                              options: [
                                ...selectedQuestion.options,
                                {
                                  id: newOptId,
                                  content: "",
                                  position: selectedQuestion.options.length,
                                  isCorrect: false,
                                },
                              ],
                            });
                            setTimeout(
                              () => optionRefs.current[newOptId]?.focus(),
                              30,
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-muted hover:bg-muted/80 text-xs font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar alternativa</span>
                        </button>
                      )}
                    </div>

                    <div
                      role={
                        selectedQuestion.type === "multiple_choice"
                          ? "group"
                          : "radiogroup"
                      }
                      aria-label="Alternativas da pergunta"
                      className="space-y-2"
                    >
                      {selectedQuestion.options.map((opt, oIdx) => {
                        const letter = String.fromCharCode(65 + oIdx);
                        return (
                          <div
                            key={opt.id}
                            className={`p-2 rounded-xl border flex items-center gap-2 transition-colors ${
                              opt.isCorrect
                                ? "bg-emerald-500/10 border-emerald-500/40"
                                : "bg-card border-border"
                            }`}
                          >
                            <button
                              type="button"
                              role={
                                selectedQuestion.type === "multiple_choice"
                                  ? "checkbox"
                                  : "radio"
                              }
                              aria-checked={opt.isCorrect}
                              onClick={() => {
                                const nextOpts = selectedQuestion.options.map(
                                  (o) => {
                                    if (
                                      selectedQuestion.type ===
                                        "single_choice" ||
                                      selectedQuestion.type === "true_false"
                                    ) {
                                      return {
                                        ...o,
                                        isCorrect: o.id === opt.id,
                                      };
                                    }
                                    return o.id === opt.id
                                      ? { ...o, isCorrect: !o.isCorrect }
                                      : o;
                                  },
                                );
                                updateSelected({ options: nextOpts });
                              }}
                              aria-label={`Marcar alternativa ${letter} como correta`}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 border transition-colors ${
                                opt.isCorrect
                                  ? "bg-emerald-500 text-white border-emerald-500"
                                  : "bg-muted text-muted-foreground border-border hover:border-foreground/30"
                              }`}
                            >
                              {opt.isCorrect ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                letter
                              )}
                            </button>

                            <input
                              ref={(el) => {
                                optionRefs.current[opt.id] = el;
                              }}
                              type="text"
                              value={opt.content}
                              onChange={(e) =>
                                updateSelected({
                                  options: selectedQuestion.options.map((o) =>
                                    o.id === opt.id
                                      ? { ...o, content: e.target.value }
                                      : o,
                                  ),
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const newOptId = makeId("opt");
                                  const nextOpts = [
                                    ...selectedQuestion.options,
                                  ];
                                  nextOpts.splice(oIdx + 1, 0, {
                                    id: newOptId,
                                    content: "",
                                    position: oIdx + 1,
                                    isCorrect: false,
                                  });
                                  updateSelected({
                                    options: nextOpts.map((o, i) => ({
                                      ...o,
                                      position: i,
                                    })),
                                  });
                                  setTimeout(
                                    () => optionRefs.current[newOptId]?.focus(),
                                    30,
                                  );
                                }
                              }}
                              placeholder={`Alternativa ${letter}`}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-border text-sm text-foreground"
                            />

                            {opt.isCorrect && (
                              <span className="text-[11px] font-semibold text-emerald-500 px-1.5 shrink-0">
                                Correta
                              </span>
                            )}

                            {selectedQuestion.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelected({
                                    options: selectedQuestion.options
                                      .filter((o) => o.id !== opt.id)
                                      .map((o, i) => ({ ...o, position: i })),
                                  })
                                }
                                aria-label="Remover alternativa"
                                className="p-1.5 rounded-md hover:text-destructive text-muted-foreground shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Type Answer Accepted Answers */}
                {selectedQuestion.type === "type_answer" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Respostas aceitas
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelected({
                            acceptedAnswers: [
                              ...selectedQuestion.acceptedAnswers,
                              {
                                id: makeId("ans"),
                                answer: "",
                                isPrimary: false,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-muted text-xs font-medium"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar equivalente</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {selectedQuestion.acceptedAnswers.map((ans, aIdx) => (
                        <div key={ans.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={ans.answer}
                            onChange={(e) =>
                              updateSelected({
                                acceptedAnswers:
                                  selectedQuestion.acceptedAnswers.map((a) =>
                                    a.id === ans.id
                                      ? { ...a, answer: e.target.value }
                                      : a,
                                  ),
                              })
                            }
                            placeholder={
                              aIdx === 0
                                ? "Resposta principal (ex: Kubernetes)"
                                : "Resposta equivalente (ex: K8s)"
                            }
                            className="flex-1 px-3 py-2 rounded-lg bg-card border border-border text-sm"
                          />
                          {selectedQuestion.acceptedAnswers.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSelected({
                                  acceptedAnswers:
                                    selectedQuestion.acceptedAnswers.filter(
                                      (a) => a.id !== ans.id,
                                    ),
                                })
                              }
                              className="p-1.5 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl bg-card border border-border p-3 grid grid-cols-1 sm:grid-cols-2 gap-1">
                      <InspectorSwitch
                        label="Ignorar maiúsculas/minúsculas"
                        checked={selectedQuestion.normalization.caseInsensitive}
                        onChange={(v) =>
                          updateSelected({
                            normalization: {
                              ...selectedQuestion.normalization,
                              caseInsensitive: v,
                            },
                          })
                        }
                      />
                      <InspectorSwitch
                        label="Ignorar espaços extras"
                        checked={selectedQuestion.normalization.trimWhitespace}
                        onChange={(v) =>
                          updateSelected({
                            normalization: {
                              ...selectedQuestion.normalization,
                              trimWhitespace: v,
                            },
                          })
                        }
                      />
                      <InspectorSwitch
                        label="Ignorar acentuação"
                        checked={selectedQuestion.normalization.ignoreAccents}
                        onChange={(v) =>
                          updateSelected({
                            normalization: {
                              ...selectedQuestion.normalization,
                              ignoreAccents: v,
                            },
                          })
                        }
                      />
                      <InspectorSwitch
                        label="Ignorar pontuação"
                        checked={
                          selectedQuestion.normalization.ignorePunctuation
                        }
                        onChange={(v) =>
                          updateSelected({
                            normalization: {
                              ...selectedQuestion.normalization,
                              ignorePunctuation: v,
                            },
                          })
                        }
                      />
                    </div>
                  </div>
                )}

                {/* 5. Explanation */}
                {QUESTION_TYPE_META[selectedQuestion.type].scorable && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Explicação da resposta correta (exibida após revelação)
                    </label>
                    <textarea
                      rows={2}
                      value={selectedQuestion.explanation ?? ""}
                      onChange={(e) =>
                        updateSelected({ explanation: e.target.value })
                      }
                      placeholder="Explique por que esta é a resposta correta..."
                      className="w-full px-3 py-2 rounded-lg bg-card border border-border text-sm"
                    />
                  </div>
                )}
              </div>
            )}
          </main>

          {/* Right Resizable Contextual Inspector */}
          {showRight && (
            <aside
              style={{
                width:
                  typeof window !== "undefined" && window.innerWidth >= 1024
                    ? `${layout.rightWidth}px`
                    : undefined,
              }}
              className="w-full lg:shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-card overflow-y-auto p-4 space-y-3 relative"
            >
              <div
                role="separator"
                aria-orientation="vertical"
                onMouseDown={(e) => startResize("right", e.clientX)}
                className="hidden lg:block absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/40 transition-colors"
              />

              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("quiz:builder.inspector", "Inspector")}
                </h3>
                {selectedQuestion &&
                  QUESTION_TYPE_META[selectedQuestion.type].scorable && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          timeLimitSeconds:
                            quiz.settings.defaultTimeLimitSeconds,
                          scoringMode: quiz.settings.defaultScoringMode,
                          maxPoints: quiz.settings.defaultMaxPoints,
                          minPoints: quiz.settings.defaultMinPoints,
                          scoreMultiplier: 1,
                        })
                      }
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      {t("quiz:builder.restoreDefaults", "Restaurar padrões")}
                    </button>
                  )}
              </div>

              {selectedQuestion &&
              QUESTION_TYPE_META[selectedQuestion.type].scorable ? (
                <>
                  {/* Timing with Presets */}
                  <div className="rounded-xl border border-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenConfigSection("timing")}
                      className="w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
                    >
                      <span>Tempo & Multiplicador</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openConfigSection === "timing" && (
                      <div className="p-3 space-y-3 text-xs">
                        <div className="space-y-1.5">
                          <label className="font-medium text-foreground">
                            Tempo limite
                          </label>
                          <div className="grid grid-cols-4 gap-1">
                            {TIME_PRESETS.map((sec) => (
                              <button
                                key={sec}
                                type="button"
                                onClick={() =>
                                  updateSelected({ timeLimitSeconds: sec })
                                }
                                className={`py-1 rounded-md border text-xs tabular-nums ${
                                  selectedQuestion.timeLimitSeconds === sec
                                    ? "bg-primary/15 border-primary text-primary font-semibold"
                                    : "bg-background border-border text-muted-foreground"
                                }`}
                              >
                                {sec}s
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            min={5}
                            max={600}
                            aria-label="Tempo limite personalizado"
                            value={selectedQuestion.timeLimitSeconds ?? 30}
                            onChange={(e) =>
                              updateSelected({
                                timeLimitSeconds: Number(e.target.value) || 30,
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-medium text-foreground">
                            Multiplicador
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {[1, 1.5, 2].map((mult) => (
                              <button
                                key={mult}
                                type="button"
                                onClick={() =>
                                  updateSelected({ scoreMultiplier: mult })
                                }
                                className={`py-1 rounded-md border text-xs tabular-nums ${
                                  selectedQuestion.scoreMultiplier === mult
                                    ? "bg-primary/15 border-primary text-primary font-semibold"
                                    : "bg-background border-border text-muted-foreground"
                                }`}
                              >
                                {mult}x
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Segmented Scoring Mode */}
                  <div className="rounded-xl border border-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenConfigSection("scoring")}
                      className="w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
                    >
                      <span>Pontuação</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openConfigSection === "scoring" && (
                      <div className="p-3 space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { id: "time_based", label: "Por tempo" },
                              { id: "fixed", label: "Fixa" },
                              ...(selectedQuestion.type === "multiple_choice"
                                ? [{ id: "partial", label: "Parcial" }]
                                : []),
                              { id: "none", label: "Nenhuma" },
                            ] as Array<{ id: QuizScoringMode; label: string }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                updateSelected({ scoringMode: mode.id })
                              }
                              className={`py-1.5 px-2 rounded-md border text-xs ${
                                selectedQuestion.scoringMode === mode.id
                                  ? "bg-primary/15 border-primary text-primary font-semibold"
                                  : "bg-background border-border text-muted-foreground"
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="font-medium">Máxima</label>
                            <input
                              type="number"
                              min={0}
                              max={10000}
                              value={selectedQuestion.maxPoints}
                              onChange={(e) =>
                                updateSelected({
                                  maxPoints: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-medium">Mínima</label>
                            <input
                              type="number"
                              min={0}
                              max={10000}
                              value={selectedQuestion.minPoints}
                              onChange={(e) =>
                                updateSelected({
                                  minPoints: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg bg-background border border-border tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Behavior Switches */}
                  <div className="rounded-xl border border-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenConfigSection("behavior")}
                      className="w-full px-3 py-2 bg-muted/40 text-xs font-semibold flex items-center justify-between"
                    >
                      <span>Exibição & Fluxo</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    {openConfigSection === "behavior" && (
                      <div className="p-3 space-y-1">
                        {(selectedQuestion.type === "single_choice" ||
                          selectedQuestion.type === "multiple_choice") && (
                          <InspectorSwitch
                            label="Randomizar alternativas"
                            checked={selectedQuestion.settings.randomizeOptions}
                            onChange={(v) =>
                              updateSelected({
                                settings: {
                                  ...selectedQuestion.settings,
                                  randomizeOptions: v,
                                },
                              })
                            }
                          />
                        )}
                        <InspectorSwitch
                          label="Exibir explicação"
                          checked={selectedQuestion.settings.showExplanation}
                          onChange={(v) =>
                            updateSelected({
                              settings: {
                                ...selectedQuestion.settings,
                                showExplanation: v,
                              },
                            })
                          }
                        />
                        <InspectorSwitch
                          label="Exibir ranking após pergunta"
                          checked={
                            selectedQuestion.settings.showLeaderboardAfter
                          }
                          onChange={(v) =>
                            updateSelected({
                              settings: {
                                ...selectedQuestion.settings,
                                showLeaderboardAfter: v,
                              },
                            })
                          }
                        />
                        <InspectorSwitch
                          label="Encerrar quando todos responderem"
                          checked={
                            selectedQuestion.settings.autoCloseOnAllAnswered
                          }
                          onChange={(v) =>
                            updateSelected({
                              settings: {
                                ...selectedQuestion.settings,
                                autoCloseOnAllAnswered: v,
                              },
                            })
                          }
                        />
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Elemento auxiliar não pontuável. Edite o título e descrição no
                  painel central.
                </p>
              )}
            </aside>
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
