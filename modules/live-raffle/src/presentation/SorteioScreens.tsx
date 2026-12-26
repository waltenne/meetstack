import { Input, Select } from "@meetstack/ui";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Crown,
  History,
  Loader2,
  Maximize,
  Minimize,
  PartyPopper,
  QrCode,
  RefreshCw,
  Shuffle,
  Sliders,
  Sparkles,
  Ticket,
  Trophy,
  UserPlus,
  XCircle,
} from "lucide-react";
import {
  getWinnerPosition,
  normalizeCode,
  sortWinnersByPosition,
  winnerPositionLabel,
  WINNER_OPTIONS,
} from "./sorteioClient.js";

const screenVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: "easeOut" as const },
  },
};

export interface ParticipantItem {
  id: string;
  name: string;
  joinedAt?: string;
}

export interface WinnerItem {
  id: string;
  name: string;
  drawId?: string;
  position?: number;
  roundNumber?: number;
  roundPosition?: number;
  drawnAt?: string;
}

export interface DrawRoundItem {
  id: string;
  roundNumber: number;
  requestedCount?: number;
  selectedCount?: number;
  totalParticipants?: number;
  previousWinnersCount?: number;
  eligibleCount?: number;
  excludePreviousWinners?: boolean;
  startedAt?: string | null;
  drawnAt?: string | null;
  winners: WinnerItem[];
}

export interface SessionData {
  code: string;
  title?: string;
  eventName?: string;
  status?: "open" | "drawing" | "drawn" | "completed" | "closed";
  participants?: ParticipantItem[];
  winners?: WinnerItem[];
  drawRounds?: DrawRoundItem[];
  settings?: {
    maxParticipants?: number;
    maxWinnersPerDraw?: number;
    displayTheme?: string;
    registrationLocked?: boolean;
  };
}

export interface TunnelInfo {
  enabled?: boolean;
  mode?: string;
  isPublic?: boolean;
  tunnelUrl?: string | null;
  message?: string;
  active?: boolean;
  publicUrl?: string | null;
  status?: string;
}

export interface ToastMessage {
  text: string;
  type: "success" | "warning" | "error" | "info";
}

export function Toast({ message }: { message: ToastMessage }) {
  const tone = {
    success:
      "border-[var(--color-accent)] bg-[var(--color-card-bg)] text-[var(--color-text)]",
    warning:
      "border-[var(--color-primary)] bg-[var(--color-card-bg)] text-[var(--color-text)]",
    error: "border-red-500 bg-[var(--color-card-bg)] text-[var(--color-text)]",
    info: "border-[var(--color-border)] bg-[var(--color-card-bg)] text-[var(--color-text)]",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      className={`fixed left-4 right-4 top-4 z-50 mx-auto max-w-xl rounded-lg border px-4 py-3 text-sm font-semibold shadow-xl ${
        tone[message.type] || tone.info
      }`}
    >
      {message.text}
    </motion.div>
  );
}

export function CreateScreen({
  loading,
  onCreate,
  manualCode,
  setManualCode,
  onParticipantLoad,
}: {
  loading: boolean;
  onCreate: () => void;
  manualCode: string;
  setManualCode: (code: string) => void;
  onParticipantLoad: (e: React.FormEvent) => void;
}) {
  return (
    <motion.main
      variants={screenVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className="relative overflow-hidden bg-[var(--color-background)] px-4 py-6 md:py-8"
    >
      <section className="section-surface relative mx-auto max-w-2xl border border-[var(--color-border)] p-4 shadow-sm md:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="eyebrow w-fit">Sorteio ao vivo</span>
          <button
            type="button"
            onClick={onCreate}
            disabled={loading}
            className="primary-cta w-full gap-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Sparkles size={18} />
            )}
            Gerar código
          </button>
        </div>

        <div className="my-4 h-px bg-[var(--color-border)]" />

        <form onSubmit={onParticipantLoad} className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-badge-bg)] text-[var(--color-accent)]">
              <UserPlus size={19} />
            </span>
            <div>
              <h2 className="font-bold leading-tight text-[var(--color-text)]">
                Participar
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Entre com o código exibido no telão.
              </p>
            </div>
          </div>

          <div>
            <FieldLabel label="Código do sorteio" />
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Input
                type="text"
                value={manualCode}
                onChange={(event) =>
                  setManualCode(normalizeCode(event.target.value))
                }
                className={`${inputClass()} font-mono uppercase tracking-[0.18em]`}
                maxLength={6}
                placeholder="6SXM9H"
                required
              />
              <button type="submit" className="secondary-cta gap-2 px-5">
                <Ticket size={18} />
                Entrar
              </button>
            </div>
          </div>
        </form>
      </section>
    </motion.main>
  );
}

export function OrganizerScreen({
  session,
  participants = [],
  winners = [],
  drawRounds = [],
  lastWinners = [],
  isDrawing = false,
  winnersCount = 1,
  setWinnersCount,
  newDrawCount = 1,
  setNewDrawCount,
  excludePreviousWinners = true,
  setExcludePreviousWinners,
  eligibleParticipantsCount = 0,
  newDrawModalOpen = false,
  setNewDrawModalOpen,
  loadingAction = "",
  qrCodeUrl = "",
  onDraw,
  onOpenNewDraw,
  onAdditionalDraw,
  onCopy,
  onFinishDraw,
  drawError,
  tunnelInfo,
  totalParticipantsCount,
}: {
  session: SessionData | null;
  participants: ParticipantItem[];
  winners: WinnerItem[];
  drawRounds: DrawRoundItem[];
  lastWinners: WinnerItem[];
  isDrawing: boolean;
  winnersCount: number;
  setWinnersCount?: (c: number) => void;
  newDrawCount: number;
  setNewDrawCount?: (c: number) => void;
  excludePreviousWinners: boolean;
  setExcludePreviousWinners?: (b: boolean) => void;
  eligibleParticipantsCount: number;
  newDrawModalOpen: boolean;
  setNewDrawModalOpen?: (b: boolean) => void;
  loadingAction: string;
  qrCodeUrl: string;
  onDraw: () => void;
  onOpenNewDraw?: () => void;
  onAdditionalDraw?: () => void;
  onCopy: () => void;
  onFinishDraw?: () => void;
  drawError?: string | null;
  tunnelInfo?: TunnelInfo | null;
  totalParticipantsCount?: number;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  const containerRef = useRef<HTMLElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const target = containerRef.current || document.documentElement;
        if (target?.requestFullscreen) {
          await target.requestFullscreen();
        } else if ((target as any)?.webkitRequestFullscreen) {
          await (target as any).webkitRequestFullscreen();
        } else {
          setIsFullscreen((prev) => !prev);
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any)?.webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        } else {
          setIsFullscreen(false);
        }
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  const latestRound =
    drawRounds?.length > 0 ? drawRounds[drawRounds.length - 1] : null;
  const visibleWinners = sortWinnersByPosition(
    lastWinners.length > 0 ? lastWinners : latestRound?.winners || winners,
  );
  const drawFinished = session?.status === "drawn" || winners.length > 0;

  const handleCopy = () => {
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const canDraw = Boolean(
    session &&
    !isDrawing &&
    !drawFinished &&
    eligibleParticipantsCount > 0 &&
    winnersCount <= eligibleParticipantsCount &&
    loadingAction !== "draw",
  );

  let eligibilityMessage: string | null = null;
  if (!drawFinished && session) {
    if (eligibleParticipantsCount === 0) {
      eligibilityMessage = t(
        "raffle:noEligibleToDraw",
        "Nenhum participante elegível para sortear",
      );
    } else if (winnersCount > eligibleParticipantsCount) {
      eligibilityMessage = t(
        "raffle:notEnoughEligible",
        "Ganhadores excedem inscritos elegíveis",
      );
    }
  }

  return (
    <motion.main
      ref={containerRef}
      variants={screenVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className={`relative w-full text-[var(--color-text)] transition-colors ${
        isFullscreen
          ? "fixed inset-0 z-50 h-screen w-screen p-4 sm:p-6 md:p-8 lg:p-10 flex flex-col justify-between overflow-hidden bg-[var(--color-background)]"
          : ""
      }`}
    >
      <div
        className={`relative z-10 w-full ${
          isFullscreen
            ? "flex-1 flex flex-col min-h-0 max-w-[1720px] mx-auto h-full"
            : "mx-auto max-w-7xl"
        }`}
      >
        {/* Short Header */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] ${
            isFullscreen ? "pb-3.5 mb-4 lg:mb-6" : "pb-3 mb-4"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex items-center justify-center rounded-lg bg-[var(--color-accent)]/10 text-[var(--color-accent)] ${
                isFullscreen ? "h-11 w-11" : "h-9 w-9"
              }`}
            >
              <Sparkles size={isFullscreen ? 22 : 18} />
            </div>
            <div className="flex items-center gap-2.5">
              <h1
                className={`font-bold tracking-tight text-[var(--color-text)] ${
                  isFullscreen ? "text-xl sm:text-2xl md:text-3xl" : "text-lg"
                }`}
              >
                {t("raffle:liveRaffleHeader", "Sorteio ao vivo")}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-badge-bg)] font-medium text-[var(--color-text-secondary)] ${
                  isFullscreen ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs"
                }`}
              >
                <span
                  className={`rounded-full ${
                    isFullscreen ? "h-2 w-2" : "h-1.5 w-1.5"
                  } ${
                    isDrawing
                      ? "bg-amber-400 animate-pulse"
                      : drawFinished
                        ? "bg-[var(--color-accent)]"
                        : "bg-emerald-400"
                  }`}
                />
                {isDrawing
                  ? t("raffle:stateDrawing", "Sorteando…")
                  : drawFinished
                    ? t("raffle:stateDrawn", "Sorteio realizado")
                    : t("raffle:stateOpen", "Entrada aberta")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {tunnelInfo && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] font-medium text-[var(--color-text-secondary)] ${
                  isFullscreen ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs"
                }`}
                title={
                  tunnelInfo.tunnelUrl || tunnelInfo.publicUrl || undefined
                }
              >
                {tunnelInfo.isPublic || tunnelInfo.active ? (
                  <>
                    <Cloud
                      size={isFullscreen ? 16 : 14}
                      className="text-emerald-400"
                    />
                    <span>Túnel Ativo</span>
                  </>
                ) : (
                  <>
                    <CloudOff
                      size={isFullscreen ? 16 : 14}
                      className="text-zinc-500"
                    />
                    <span>Modo Local</span>
                  </>
                )}
              </span>
            )}

            {onFinishDraw && (
              <button
                type="button"
                onClick={onFinishDraw}
                disabled={isDrawing || loadingAction === "delete"}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] font-semibold text-[var(--color-text)] transition hover:bg-[var(--color-card-hover)] disabled:opacity-50 ${
                  isFullscreen ? "px-3.5 py-2 text-sm" : "px-3 py-1.5 text-xs"
                }`}
              >
                <RefreshCw
                  size={isFullscreen ? 15 : 13}
                  className={loadingAction === "delete" ? "animate-spin" : ""}
                />
                <span>{t("raffle:newCode", "Novo Código")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] font-semibold text-[var(--color-text)] transition hover:bg-[var(--color-card-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                isFullscreen ? "px-3.5 py-2 text-sm" : "px-3 py-1.5 text-xs"
              }`}
              title={
                isFullscreen
                  ? t("raffle:exitFullscreen", "Sair da tela cheia")
                  : t("raffle:fullscreen", "Tela cheia")
              }
              aria-label={
                isFullscreen
                  ? t("raffle:exitFullscreen", "Sair da tela cheia")
                  : t("raffle:fullscreen", "Tela cheia")
              }
            >
              {isFullscreen ? (
                <Minimize
                  size={isFullscreen ? 15 : 13}
                  className="text-[var(--color-accent)]"
                />
              ) : (
                <Maximize size={isFullscreen ? 15 : 13} />
              )}
              <span>
                {isFullscreen
                  ? t("raffle:exitFullscreen", "Sair da tela cheia")
                  : t("raffle:fullscreen", "Tela cheia")}
              </span>
            </button>
          </div>
        </header>

        {/* Two-column layout aligned at the top */}
        <div
          className={`grid grid-cols-1 gap-4 sm:gap-6 ${
            isFullscreen
              ? "flex-1 min-h-0 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]"
              : "items-start lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]"
          }`}
        >
          {/* Main Stage Column */}
          <section
            className={`flex flex-col items-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)]/50 shadow-sm ${
              isFullscreen
                ? "h-full flex-1 min-h-0 justify-center p-6 md:p-8 lg:p-10"
                : "min-h-[380px] md:min-h-[420px] justify-start p-4 md:p-6"
            }`}
          >
            <AnimatePresence mode="wait">
              {isDrawing ? (
                <DrawingStage
                  key="drawing"
                  participants={participants}
                  isFullscreen={isFullscreen}
                />
              ) : drawFinished && visibleWinners.length > 0 ? (
                <WinnerStage
                  key="winners"
                  winners={visibleWinners}
                  isFullscreen={isFullscreen}
                />
              ) : (
                <EntryStage
                  key="entry"
                  qrCodeUrl={qrCodeUrl}
                  code={session?.code}
                  participantsCount={
                    totalParticipantsCount ?? participants.length
                  }
                  isFullscreen={isFullscreen}
                />
              )}
            </AnimatePresence>
          </section>

          {/* Lateral Column - Organizer Controls */}
          <aside
            className={`rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)] shadow-sm flex flex-col ${
              isFullscreen
                ? "h-full min-h-0 justify-between p-5 md:p-6 lg:p-7 overflow-y-auto"
                : "space-y-4 p-5"
            }`}
          >
            <div className={isFullscreen ? "space-y-5" : "space-y-4"}>
              <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                <Sliders
                  size={isFullscreen ? 16 : 14}
                  className="text-[var(--color-accent)]"
                />
                <span className={isFullscreen ? "text-sm" : "text-xs"}>
                  Controles
                </span>
              </div>

              {/* 1. Quantidade de ganhadores */}
              <div>
                <FieldLabel
                  label={t(
                    "raffle:numberOfWinners",
                    "Quantidade de ganhadores",
                  )}
                />
                <Select
                  value={winnersCount}
                  onChange={(event) =>
                    setWinnersCount?.(Number(event.target.value))
                  }
                  className={inputClass(
                    isFullscreen
                      ? "h-12 font-semibold text-base"
                      : "h-11 font-semibold",
                  )}
                  disabled={!session || isDrawing || drawFinished}
                >
                  {WINNER_OPTIONS.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </Select>
              </div>

              {/* 2. Sortear */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={onDraw}
                  disabled={!canDraw}
                  className={`primary-cta w-full gap-2 font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                    isFullscreen ? "h-14 text-lg" : "h-12 text-base"
                  }`}
                >
                  {loadingAction === "draw" || isDrawing ? (
                    <>
                      <Loader2
                        className="animate-spin"
                        size={isFullscreen ? 22 : 18}
                      />
                      <span>{t("raffle:drawing", "Sorteando…")}</span>
                    </>
                  ) : (
                    <>
                      <Shuffle size={isFullscreen ? 22 : 18} />
                      <span>{t("raffle:drawButton", "Sortear")}</span>
                    </>
                  )}
                </button>
                {eligibilityMessage && !isDrawing && (
                  <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-amber-500/90">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                    {eligibilityMessage}
                  </p>
                )}
                {drawError && (
                  <p className="flex items-center gap-1.5 px-1 text-xs font-medium text-rose-400">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-400" />
                    {drawError}
                  </p>
                )}
              </div>

              {/* 3. Copiar link */}
              <button
                type="button"
                onClick={handleCopy}
                className={`secondary-cta w-full gap-2 font-medium transition-all ${
                  isFullscreen ? "h-12 text-base" : "h-11 text-sm"
                }`}
              >
                {copied ? (
                  <>
                    <Check size={16} className="text-[var(--color-accent)]" />
                    <span className="font-semibold text-[var(--color-accent)]">
                      {t("raffle:linkCopied", "Link copiado")}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy size={16} />
                    <span>{t("raffle:copyLink", "Copiar link")}</span>
                  </>
                )}
              </button>

              {/* Ações pós-sorteio */}
              {drawFinished && (
                <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
                  {onOpenNewDraw && (
                    <button
                      type="button"
                      onClick={onOpenNewDraw}
                      disabled={
                        !session || isDrawing || loadingAction === "draw"
                      }
                      className={`primary-cta w-full gap-2 font-semibold ${
                        isFullscreen ? "h-12 text-base" : "h-11 text-sm"
                      }`}
                    >
                      <Shuffle size={16} />
                      {t("raffle:drawAgain", "Sortear novamente")}
                    </button>
                  )}

                  {onFinishDraw && (
                    <button
                      type="button"
                      onClick={onFinishDraw}
                      disabled={loadingAction === "delete"}
                      className={`secondary-cta w-full gap-2 ${
                        isFullscreen ? "h-12 text-base" : "h-11 text-sm"
                      }`}
                    >
                      {loadingAction === "delete" ? (
                        <Loader2 className="animate-spin" size={16} />
                      ) : (
                        <RefreshCw size={16} />
                      )}
                      {t("raffle:clearHistory", "Novo sorteio")}
                    </button>
                  )}
                </div>
              )}
            </div>

            {drawRounds?.length > 0 && (
              <div
                className={
                  isFullscreen ? "mt-4 flex-1 overflow-y-auto min-h-0" : ""
                }
              >
                <DrawHistory rounds={drawRounds} />
              </div>
            )}
          </aside>
        </div>
      </div>

      <AnimatePresence>
        {newDrawModalOpen && onAdditionalDraw && setNewDrawModalOpen && (
          <AdditionalDrawModal
            participantsCount={participants.length}
            winnersCount={winners.length}
            eligibleParticipantsCount={eligibleParticipantsCount}
            value={newDrawCount}
            setValue={(val) => setNewDrawCount?.(val)}
            excludePreviousWinners={excludePreviousWinners}
            setExcludePreviousWinners={(val) =>
              setExcludePreviousWinners?.(val)
            }
            maxWinnersPerDraw={session?.settings?.maxWinnersPerDraw}
            loading={loadingAction === "draw"}
            onClose={() => setNewDrawModalOpen(false)}
            onConfirm={onAdditionalDraw}
          />
        )}
      </AnimatePresence>
    </motion.main>
  );
}

export function AdditionalDrawModal({
  participantsCount,
  winnersCount,
  eligibleParticipantsCount,
  value,
  setValue,
  excludePreviousWinners,
  setExcludePreviousWinners,
  maxWinnersPerDraw = 10,
  loading,
  onClose,
  onConfirm,
}: {
  participantsCount: number;
  winnersCount: number;
  eligibleParticipantsCount: number;
  value: number;
  setValue: (n: number) => void;
  excludePreviousWinners: boolean;
  setExcludePreviousWinners: (b: boolean) => void;
  maxWinnersPerDraw?: number;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const requestedCount = Number.parseInt(String(value), 10) || 1;
  const limitedByEligible =
    eligibleParticipantsCount > 0 && requestedCount > eligibleParticipantsCount;
  const safeMax = Math.max(1, maxWinnersPerDraw || 10);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4 py-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.98 }}
        className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-5 text-[var(--color-text)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="eyebrow">Nova rodada</span>
            <h2 className="mt-2 text-2xl font-extrabold">Novo Sorteio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className={iconButtonClass()}
            aria-label="Fechar"
          >
            <XCircle size={18} />
          </button>
        </div>

        <div className="mt-5">
          <FieldLabel label="Quantidade de novos ganhadores" />
          <Input
            type="number"
            min={1}
            max={safeMax}
            value={value}
            onChange={(event) => {
              const nextValue = Number.parseInt(event.target.value, 10) || 1;
              setValue(Math.max(1, Math.min(nextValue, safeMax)));
            }}
            className={inputClass("h-12 font-bold")}
            disabled={loading}
          />
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-sm font-semibold text-[var(--color-text)]">
          <input
            type="checkbox"
            checked={excludePreviousWinners}
            onChange={(event) =>
              setExcludePreviousWinners(event.target.checked)
            }
            className="mt-1 h-4 w-4 accent-[var(--color-accent)]"
            disabled={loading}
          />
          <span>Excluir ganhadores anteriores</span>
        </label>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <SummaryMetric label="Inscritos" value={participantsCount} />
          <SummaryMetric label="Já sorteados" value={winnersCount} />
          <SummaryMetric label="Elegíveis" value={eligibleParticipantsCount} />
        </div>

        {limitedByEligible && (
          <p className="mt-4 rounded-lg border border-[var(--color-primary)] bg-[var(--color-badge-bg)] px-3 py-2 text-sm font-semibold text-[var(--color-text)]">
            Há apenas {eligibleParticipantsCount} participante
            {eligibleParticipantsCount !== 1 ? "s" : ""} elegível
            {eligibleParticipantsCount !== 1 ? "s" : ""}. O sorteio será
            limitado a esse total.
          </p>
        )}

        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="secondary-cta h-12 w-full"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading || eligibleParticipantsCount < 1}
            className="primary-cta h-12 w-full gap-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Shuffle size={18} />
            )}
            Sortear
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-3 text-center">
      <div className="text-xl font-extrabold text-[var(--color-accent)]">
        {value}
      </div>
      <div className="mt-1 text-[11px] font-bold uppercase text-[var(--color-text-secondary)]">
        {label}
      </div>
    </div>
  );
}

export function DrawHistory({ rounds }: { rounds: DrawRoundItem[] }) {
  return (
    <div className="mt-5 border-t border-[var(--color-border)] pt-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--color-text)]">
        <History size={16} className="text-[var(--color-accent)]" />
        Histórico
      </div>
      <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
        {rounds.map((round, index) => (
          <div
            key={round.id || `round-${index}`}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[var(--color-text)]">
                {roundOrdinalLabel(round.roundNumber || index + 1)} rodada
              </span>
              <span className="text-xs font-bold text-[var(--color-text-secondary)]">
                {round.winners?.length || 0} ganhador
                {round.winners?.length === 1 ? "" : "es"}
              </span>
            </div>
            <ol className="mt-2 space-y-1 text-sm text-[var(--color-text-secondary)]">
              {(round.winners || []).map((winner, winnerIndex) => (
                <li
                  key={winner.drawId || `${winner.id}-${winnerIndex}`}
                  className="flex gap-2"
                >
                  <span className="font-bold text-[var(--color-accent)]">
                    {winnerPositionLabel(
                      winner.roundPosition || winnerIndex + 1,
                    )}
                  </span>
                  <span className="min-w-0 truncate">{winner.name}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EntryStage({
  qrCodeUrl,
  code,
  participantsCount,
  isFullscreen = false,
}: {
  qrCodeUrl: string;
  code?: string;
  participantsCount: number;
  isFullscreen?: boolean;
}) {
  const { t } = useTranslation(["raffle", "common"]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex w-full flex-col items-center justify-center ${
        isFullscreen ? "h-full flex-1 py-4 justify-around" : "py-2"
      }`}
    >
      {/* 1. Escaneie para participar */}
      <div
        className={`flex items-center gap-2 font-semibold tracking-wider uppercase text-[var(--color-text-secondary)] ${
          isFullscreen
            ? "mb-4 text-sm md:text-base lg:text-lg"
            : "mb-3 text-xs md:text-sm"
        }`}
      >
        <QrCode
          size={isFullscreen ? 22 : 16}
          className="text-[var(--color-accent)]"
        />
        <span>{t("raffle:scanToJoin", "Escaneie para participar")}</span>
      </div>

      {/* 2. QR Code (Static, Pure White, Crisp Border/Margin) */}
      <div
        className={`relative flex items-center justify-center rounded-2xl md:rounded-3xl bg-white shadow-xl border border-black/10 transition-all ${
          isFullscreen ? "p-5 sm:p-6 md:p-8" : "p-3 md:p-4"
        }`}
      >
        {qrCodeUrl ? (
          <img
            src={qrCodeUrl}
            alt={`QR Code ${code || ""}`}
            className={`aspect-square object-contain transition-all ${
              isFullscreen
                ? "h-60 w-60 sm:h-72 sm:w-72 md:h-80 md:w-80 lg:h-96 lg:w-96 xl:h-[420px] xl:w-[420px] max-h-[48vh]"
                : "h-44 w-44 sm:h-52 sm:w-52 md:h-60 md:w-60 lg:h-64 lg:w-64 max-h-[38vh]"
            }`}
          />
        ) : (
          <div
            className={`flex items-center justify-center bg-zinc-100 text-zinc-400 aspect-square ${
              isFullscreen
                ? "h-60 w-60 sm:h-72 sm:w-72 md:h-80 md:w-80 lg:h-96 lg:w-96 xl:h-[420px] xl:w-[420px] max-h-[48vh]"
                : "h-44 w-44 sm:h-52 sm:w-52 md:h-60 md:w-60 lg:h-64 lg:w-64 max-h-[38vh]"
            }`}
          >
            <Loader2
              className="animate-spin text-zinc-400"
              size={isFullscreen ? 40 : 32}
            />
          </div>
        )}
      </div>

      {/* 3. Ou entre com o código */}
      <div
        className={`text-center ${isFullscreen ? "mt-4 md:mt-6" : "mt-3 md:mt-4"}`}
      >
        <p
          className={`font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] ${
            isFullscreen ? "text-xs md:text-sm" : "text-xs"
          }`}
        >
          {t("raffle:orEnterWithCode", "Ou entre com o código")}
        </p>
        <div
          className={`select-all font-mono font-black text-[var(--color-accent)] ${
            isFullscreen
              ? "mt-2 text-4xl sm:text-5xl md:text-6xl lg:text-7xl tracking-[0.25em]"
              : "mt-1 text-2xl sm:text-3xl md:text-4xl tracking-[0.22em]"
          }`}
        >
          {code || "------"}
        </div>
      </div>

      {/* 4. Contador em uma única linha */}
      <div
        className={`flex items-center justify-center ${isFullscreen ? "mt-4 md:mt-5" : "mt-3"}`}
      >
        <ParticipantCount
          value={participantsCount}
          isFullscreen={isFullscreen}
        />
      </div>
    </motion.div>
  );
}

export function DrawingStage({
  participants,
  isFullscreen = false,
}: {
  participants: ParticipantItem[];
  isFullscreen?: boolean;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  const shouldReduceMotion = useReducedMotion();
  const names = participants.slice(-20);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`flex w-full flex-col items-center justify-center text-center ${
        isFullscreen
          ? "h-full flex-1 max-w-4xl py-6 justify-center"
          : "max-w-2xl py-8"
      }`}
    >
      <div
        className={`flex items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-badge-bg)] text-[var(--color-accent)] shadow-md ${
          isFullscreen ? "h-20 w-20 md:h-24 md:w-24 rounded-3xl" : "h-16 w-16"
        }`}
      >
        <Sparkles
          size={isFullscreen ? 36 : 28}
          className={shouldReduceMotion ? "" : "animate-spin"}
        />
      </div>

      <h2
        className={`mt-5 font-black uppercase tracking-tight text-[var(--color-text)] ${
          isFullscreen
            ? "text-4xl sm:text-5xl md:text-6xl lg:text-7xl"
            : "text-3xl sm:text-4xl md:text-5xl"
        }`}
      >
        {t("raffle:drawing", "Sorteando…")}
      </h2>

      {/* Barra de progresso de 5 segundos */}
      <div
        className={`overflow-hidden rounded-full bg-[var(--color-badge-bg)] border border-[var(--color-border)]/50 ${
          isFullscreen
            ? "mt-8 h-3.5 w-full max-w-xl"
            : "mt-6 h-2 w-full max-w-md"
        }`}
      >
        <motion.div
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: 5, ease: "easeInOut" }}
          className="h-full rounded-full bg-[var(--color-accent)]"
        />
      </div>

      {names.length > 0 && !shouldReduceMotion && (
        <div
          className={`relative overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]/80 ${
            isFullscreen
              ? "mt-10 w-full max-w-2xl py-4"
              : "mt-8 w-full max-w-lg py-3"
          }`}
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-[var(--color-background)] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-[var(--color-background)] to-transparent" />

          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
            className="flex w-max gap-3"
          >
            {[...names, ...names].map((p, idx) => (
              <span
                key={`${p.id}-${idx}`}
                className={`rounded-lg border border-[var(--color-border)]/60 bg-[var(--color-badge-bg)] font-semibold text-[var(--color-text-secondary)] ${
                  isFullscreen ? "px-4 py-1.5 text-base" : "px-3 py-1 text-sm"
                }`}
              >
                {p.name}
              </span>
            ))}
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}

export function WinnerStage({
  winners,
  isFullscreen = false,
}: {
  winners: WinnerItem[];
  isFullscreen?: boolean;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  const shouldReduceMotion = useReducedMotion();
  const count = winners.length;
  const isMulti = count > 1;
  const isCrowded = count > 4;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`flex w-full flex-col items-center justify-center ${
        isFullscreen ? "h-full flex-1 max-w-5xl py-6 justify-center" : "py-4"
      }`}
    >
      <div
        className={`flex items-center justify-center gap-2 text-[var(--color-accent)] ${
          isFullscreen ? "mb-8 text-base md:text-lg" : "mb-6 text-xs md:text-sm"
        }`}
      >
        <Trophy size={isFullscreen ? 34 : 26} />
        <span className="font-bold uppercase tracking-widest">
          {t("raffle:winners", "Ganhador" + (isMulti ? "es" : ""))}
        </span>
      </div>

      <div
        className={`w-full max-w-4xl grid gap-3.5 ${
          isCrowded ? "sm:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {winners.map((winner, index) => {
          const pos = getWinnerPosition(winner, index);
          const delay = shouldReduceMotion ? 0 : Math.min(index * 0.12, 1.2);

          return (
            <motion.div
              key={winner.drawId || `${winner.id}-${index}`}
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 14, scale: 0.97 }
              }
              animate={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              transition={{
                delay,
                duration: 0.35,
                ease: "easeOut",
              }}
              className={`flex items-center justify-between gap-4 rounded-xl border-2 border-[var(--color-accent)]/80 bg-gradient-to-r from-[var(--color-card-bg)] via-[var(--color-badge-bg)] to-[var(--color-card-bg)] shadow-lg ${
                isFullscreen ? "px-6 py-5 md:py-6 lg:py-7" : "px-5 py-4 md:py-5"
              }`}
            >
              <div className="flex items-center gap-4 min-w-0">
                <span
                  className={`shrink-0 items-center justify-center rounded-lg border border-[var(--color-accent)]/50 bg-[var(--color-accent)]/15 font-mono font-black text-[var(--color-accent)] flex ${
                    isFullscreen
                      ? "h-14 w-14 text-xl sm:text-2xl"
                      : "h-10 w-10 sm:h-12 sm:w-12 text-base sm:text-xl"
                  }`}
                >
                  {winnerPositionLabel(pos)}
                </span>
                <span
                  className={`truncate font-black tracking-tight text-[var(--color-text)] ${
                    isFullscreen
                      ? "text-3xl sm:text-4xl md:text-5xl lg:text-6xl"
                      : "text-2xl sm:text-3xl md:text-4xl"
                  }`}
                >
                  {winner.name}
                </span>
              </div>
              <Crown
                size={isFullscreen ? 36 : isCrowded ? 24 : 32}
                className="shrink-0 text-[var(--color-accent)]"
              />
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

function ParticipantCount({
  value,
  isFullscreen = false,
}: {
  value: number;
  isFullscreen?: boolean;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  const shouldReduceMotion = useReducedMotion();

  if (value === 0) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-[var(--color-border)]/60 bg-[var(--color-badge-bg)]/80 font-medium text-[var(--color-text-secondary)] ${
          isFullscreen ? "px-5 py-2 text-base" : "px-4 py-1.5 text-sm"
        }`}
      >
        <span className="h-2 w-2 rounded-full bg-zinc-500 animate-pulse" />
        <span>
          {t("raffle:waitingParticipants", "Aguardando participantes")}
        </span>
      </div>
    );
  }

  const label =
    value === 1
      ? t("raffle:participantEnrolledSingle", "participante inscrito")
      : t("raffle:participantsEnrolledPlural", "participantes inscritos");

  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-full border border-[var(--color-border)]/80 bg-[var(--color-badge-bg)] font-medium text-[var(--color-text)] shadow-sm ${
        isFullscreen
          ? "px-6 py-2.5 text-base md:text-lg"
          : "px-4 py-1.5 text-sm"
      }`}
    >
      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
      <span className="tabular-nums font-bold text-[var(--color-accent)]">
        {shouldReduceMotion ? (
          value
        ) : (
          <motion.span
            key={value}
            initial={{ opacity: 0.5, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="inline-block"
          >
            {value}
          </motion.span>
        )}
      </span>
      <span>{label}</span>
    </div>
  );
}

function roundOrdinalLabel(value: number) {
  return `${value}ª`;
}

export function ParticipantScreen({
  session,
  activeCode,
  manualCode,
  setManualCode,
  participantName,
  setParticipantName,
  participant,
  participantWinner,
  participantWon,
  isDrawing,
  drawFinished,
  loadingAction,
  onLoadSession,
  onRegister,
}: {
  session: SessionData | null;
  activeCode: string;
  manualCode: string;
  setManualCode: (s: string) => void;
  participantName: string;
  setParticipantName: (s: string) => void;
  participant?: ParticipantItem;
  participantWinner?: WinnerItem;
  participantWon: boolean;
  isDrawing: boolean;
  drawFinished: boolean;
  loadingAction: string;
  onLoadSession: (e: React.FormEvent) => void;
  onRegister: (e: React.FormEvent) => void;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  return (
    <motion.main
      variants={screenVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(180deg,var(--color-background),var(--color-card-bg))] px-4 py-10"
    >
      <section className="section-surface relative z-10 w-full max-w-2xl border border-[var(--color-border)] p-5 shadow-xl md:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <span className="eyebrow">
              {t("common:participants", "Participante")}
            </span>
            <h1 className="mt-3 text-3xl font-extrabold text-[var(--color-text)]">
              {t("raffle:participantPageTitle", "Entrar no sorteio")}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="text"
              value={activeCode || manualCode || "------"}
              readOnly
              aria-label={t("common:code", "Código do sorteio")}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] px-3 py-2 font-mono text-lg font-extrabold tracking-[0.14em] text-[var(--color-accent)] w-32 text-center outline-none"
            />
          </div>
        </div>

        {!activeCode && (
          <form onSubmit={onLoadSession} className="mb-5">
            <FieldLabel label={t("common:code", "Código do sorteio")} />
            <div className="flex gap-2">
              <Input
                type="text"
                value={manualCode}
                onChange={(event) =>
                  setManualCode(normalizeCode(event.target.value))
                }
                className={`${inputClass()} font-mono uppercase tracking-[0.18em]`}
                maxLength={6}
                placeholder="6SXM9H"
                required
              />
              <button
                type="submit"
                className={iconButtonClass()}
                aria-label="Carregar sorteio"
              >
                <RefreshCw size={18} />
              </button>
            </div>
          </form>
        )}

        {participant ? (
          <ParticipantResult
            participant={participant}
            participantWinner={participantWinner}
            isDrawing={isDrawing}
            drawFinished={drawFinished}
            participantWon={participantWon}
          />
        ) : (
          <form onSubmit={onRegister} className="space-y-4">
            <div>
              <FieldLabel
                label={t("raffle:participantNameLabel", "Seu nome")}
              />
              <Input
                type="text"
                value={participantName}
                onChange={(event) => setParticipantName(event.target.value)}
                className={inputClass()}
                maxLength={80}
                placeholder={t(
                  "raffle:participantNamePlaceholder",
                  "Ex.: Ana Clara",
                )}
                disabled={
                  !activeCode ||
                  session?.status === "drawing" ||
                  session?.status === "drawn" ||
                  session?.status === "closed"
                }
                required
              />
            </div>
            <button
              type="submit"
              disabled={
                !activeCode ||
                session?.status === "drawing" ||
                session?.status === "drawn" ||
                session?.status === "closed" ||
                loadingAction === "join"
              }
              className="primary-cta w-full gap-2 text-base disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === "join" ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                <UserPlus size={20} />
              )}
              {t("raffle:joinButton", "Entrar no Sorteio")}
            </button>
          </form>
        )}
      </section>
    </motion.main>
  );
}

export function ParticipantResult({
  participant,
  participantWinner,
  isDrawing,
  drawFinished,
  participantWon,
}: {
  participant: ParticipantItem;
  participantWinner?: WinnerItem;
  isDrawing: boolean;
  drawFinished: boolean;
  participantWon: boolean;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  if (isDrawing) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-6 text-center shadow-[0_0_36px_rgba(212,161,138,0.14)]"
      >
        <motion.div
          animate={{ opacity: [0.7, 1, 0.7], scale: [1, 1.05, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-badge-bg)] text-[var(--color-accent)]"
        >
          <Sparkles size={28} />
        </motion.div>
        <h2 className="mt-4 text-3xl font-extrabold text-[var(--color-text)]">
          {t("raffle:drawing", "O sorteio começou!")}
        </h2>
        <p className="mt-2 text-[var(--color-text-secondary)]">
          {t("raffle:waitOnScreen", "Aguarde o resultado.")}
        </p>
        <div className="mx-auto mt-5 h-1 max-w-xs overflow-hidden rounded-full bg-[var(--color-badge-bg)]">
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            className="h-full w-1/2 rounded-full bg-[var(--color-accent)]"
          />
        </div>
      </motion.div>
    );
  }

  if (!drawFinished) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-6 text-center"
      >
        <CheckCircle2
          className="mx-auto text-[var(--color-accent)]"
          size={44}
        />
        <div className="mt-2 text-sm font-bold text-emerald-400">
          {t("raffle:youAreIn", "Inscrição Confirmada!")}
        </div>
        <h2 className="mt-2 text-2xl font-extrabold text-[var(--color-text)]">
          {participant.name}
        </h2>
        <p className="mt-2 text-[var(--color-text-secondary)]">
          {t(
            "raffle:waitOnScreen",
            "Nome confirmado. Aguarde o sorteio no telão.",
          )}
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`rounded-xl border p-6 text-center ${
        participantWon
          ? "border-[var(--color-accent)] bg-[var(--color-primary)]/15"
          : "border-[var(--color-border)] bg-[var(--color-background)]"
      }`}
    >
      <div className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-semibold">
        <CheckCircle2 size={14} />
        <span>{t("raffle:youAreIn", "Inscrição Confirmada!")}</span>
      </div>

      {participantWon ? (
        <>
          <PartyPopper
            className="mx-auto text-[var(--color-accent)]"
            size={52}
          />
          <h2 className="mt-4 text-3xl font-extrabold text-[var(--color-text)]">
            {t("raffle:youWon", "Você ganhou")}
            {participantWinner
              ? ` em ${winnerPositionLabel(getWinnerPosition(participantWinner, 0))} lugar`
              : ""}
            !
          </h2>
        </>
      ) : (
        <>
          <XCircle
            className="mx-auto text-[var(--color-text-secondary)]"
            size={52}
          />
          <h2 className="mt-4 text-3xl font-extrabold text-[var(--color-text)]">
            {t("raffle:notThisTime", "Não foi dessa vez")}
          </h2>
        </>
      )}
      <p className="mt-2 text-[var(--color-text-secondary)]">
        {participant.name}
      </p>
    </motion.div>
  );
}

export function BouncingDrawName({
  participants,
}: {
  participants: ParticipantItem[];
}) {
  const names = useMemo(
    () => participants.map((participant) => participant.name).filter(Boolean),
    [participants],
  );
  const [nameIndex, setNameIndex] = useState(0);
  const nameRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef({
    x: 24,
    y: 24,
    vx: 420,
    vy: 300,
    lastTime: 0,
    lastNameSwap: 0,
  });

  useEffect(() => {
    setNameIndex(0);
  }, [names.length]);

  useEffect(() => {
    if (names.length === 0 || typeof window === "undefined") {
      return undefined;
    }

    const element = nameRef.current;
    if (!element) {
      return undefined;
    }

    let animationFrame = 0;
    let obstacles: Array<{
      left: number;
      top: number;
      right: number;
      bottom: number;
    }> = [];
    let lastObstacleRead = 0;
    const padding = 10;
    const obstaclePadding = 12;
    const speed = Math.min(Math.max(window.innerWidth * 0.32, 430), 700);
    const angle = -0.62;
    const state = motionRef.current;

    state.vx = Math.cos(angle) * speed;
    state.vy = Math.sin(angle) * speed;
    state.lastTime = 0;
    state.lastNameSwap = 0;

    const obstacleSelector = [
      '[data-sorteio-obstacle="true"]',
      ".sorteio-control-panel",
      ".section-surface",
      ".primary-cta",
      ".secondary-cta",
      '[role="dialog"]',
      "button",
      "input",
      "select",
    ].join(",");

    const readObstacles = () => {
      const nodes = Array.from(document.querySelectorAll(obstacleSelector));

      obstacles = nodes
        .filter((node) => node !== element && !element.contains(node))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            left: rect.left - obstaclePadding,
            top: rect.top - obstaclePadding,
            right: rect.right + obstaclePadding,
            bottom: rect.bottom + obstaclePadding,
          };
        })
        .filter((rect) => {
          const width = rect.right - rect.left;
          const height = rect.bottom - rect.top;

          return (
            width > 6 &&
            height > 6 &&
            rect.right > 0 &&
            rect.bottom > 0 &&
            rect.left < window.innerWidth &&
            rect.top < window.innerHeight &&
            width < window.innerWidth * 0.92 &&
            height < window.innerHeight * 0.92
          );
        });
    };

    const rectFor = (x: number, y: number, width: number, height: number) => ({
      left: x,
      top: y,
      right: x + width,
      bottom: y + height,
    });

    const intersects = (
      first: { left: number; top: number; right: number; bottom: number },
      second: { left: number; top: number; right: number; bottom: number },
    ) => {
      return (
        first.left < second.right &&
        first.right > second.left &&
        first.top < second.bottom &&
        first.bottom > second.top
      );
    };

    const placeSafely = () => {
      readObstacles();
      const bounds = element.getBoundingClientRect();
      const width = bounds.width || 240;
      const height = bounds.height || 60;
      const maxX = Math.max(padding, window.innerWidth - width - padding);
      const maxY = Math.max(padding, window.innerHeight - height - padding);

      for (let attempt = 0; attempt < 40; attempt += 1) {
        const x = padding + Math.random() * Math.max(1, maxX - padding);
        const y = padding + Math.random() * Math.max(1, maxY - padding);
        const nextRect = rectFor(x, y, width, height);

        if (!obstacles.some((obstacle) => intersects(nextRect, obstacle))) {
          state.x = x;
          state.y = y;
          element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          return;
        }
      }

      state.x = padding;
      state.y = Math.max(padding, maxY);
      element.style.transform = `translate3d(${state.x}px, ${state.y}px, 0)`;
    };

    const clampToWindow = (
      position: { x: number; y: number },
      maxX: number,
      maxY: number,
    ) => {
      let { x, y } = position;
      let collided = false;

      if (x <= padding) {
        x = padding;
        state.vx = Math.abs(state.vx);
        collided = true;
      } else if (x >= maxX) {
        x = maxX;
        state.vx = -Math.abs(state.vx);
        collided = true;
      }

      if (y <= padding) {
        y = padding;
        state.vy = Math.abs(state.vy);
        collided = true;
      } else if (y >= maxY) {
        y = maxY;
        state.vy = -Math.abs(state.vy);
        collided = true;
      }

      return { x, y, collided };
    };

    const resolveObstacleCollisions = (
      position: { x: number; y: number },
      size: { width: number; height: number },
      maxX: number,
      maxY: number,
    ) => {
      let { x, y } = position;
      let collided = false;

      for (let pass = 0; pass < 2; pass += 1) {
        let resolvedThisPass = false;

        for (const obstacle of obstacles) {
          const currentRect = rectFor(x, y, size.width, size.height);

          if (!intersects(currentRect, obstacle)) {
            continue;
          }

          const overlapLeft = currentRect.right - obstacle.left;
          const overlapRight = obstacle.right - currentRect.left;
          const overlapTop = currentRect.bottom - obstacle.top;
          const overlapBottom = obstacle.bottom - currentRect.top;
          const minOverlap = Math.min(
            overlapLeft,
            overlapRight,
            overlapTop,
            overlapBottom,
          );

          if (minOverlap === overlapLeft) {
            x = obstacle.left - size.width;
            state.vx = -Math.abs(state.vx);
          } else if (minOverlap === overlapRight) {
            x = obstacle.right;
            state.vx = Math.abs(state.vx);
          } else if (minOverlap === overlapTop) {
            y = obstacle.top - size.height;
            state.vy = -Math.abs(state.vy);
          } else {
            y = obstacle.bottom;
            state.vy = Math.abs(state.vy);
          }

          x = Math.max(padding, Math.min(x, maxX));
          y = Math.max(padding, Math.min(y, maxY));
          collided = true;
          resolvedThisPass = true;
        }

        if (!resolvedThisPass) {
          break;
        }
      }

      return { x, y, collided };
    };

    const keepConstantSpeed = () => {
      const currentSpeed = Math.hypot(state.vx, state.vy) || speed;
      state.vx = (state.vx / currentSpeed) * speed;
      state.vy = (state.vy / currentSpeed) * speed;
    };

    const swapName = (time: number) => {
      if (time - state.lastNameSwap < 180) {
        return;
      }

      state.lastNameSwap = time;
      setNameIndex((currentIndex) => (currentIndex + 1) % names.length);
    };

    const tick = (time: number) => {
      if (!state.lastTime) {
        state.lastTime = time;
        placeSafely();
      }

      if (time - lastObstacleRead > 180) {
        readObstacles();
        lastObstacleRead = time;
      }

      const bounds = element.getBoundingClientRect();
      const width = bounds.width || 240;
      const height = bounds.height || 60;
      const maxX = Math.max(padding, window.innerWidth - width - padding);
      const maxY = Math.max(padding, window.innerHeight - height - padding);
      const delta = Math.min((time - state.lastTime) / 1000, 0.034);
      const stepCount = Math.max(1, Math.ceil((speed * delta) / 8));
      const stepDelta = delta / stepCount;
      const size = { width, height };
      let nextX = state.x;
      let nextY = state.y;
      let collided = false;

      for (let step = 0; step < stepCount; step += 1) {
        nextX += state.vx * stepDelta;
        nextY += state.vy * stepDelta;

        const bounded = clampToWindow({ x: nextX, y: nextY }, maxX, maxY);
        nextX = bounded.x;
        nextY = bounded.y;
        collided = collided || bounded.collided;

        const resolved = resolveObstacleCollisions(
          { x: nextX, y: nextY },
          size,
          maxX,
          maxY,
        );
        nextX = resolved.x;
        nextY = resolved.y;
        collided = collided || resolved.collided;

        keepConstantSpeed();
      }

      state.x = nextX;
      state.y = nextY;
      state.lastTime = time;

      if (collided) {
        swapName(time);
      }

      element.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
      animationFrame = window.requestAnimationFrame(tick);
    };

    animationFrame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [names]);

  if (names.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <span
        ref={nameRef}
        className="absolute left-0 top-0 max-w-[72vw] truncate whitespace-nowrap text-4xl font-black uppercase text-white md:text-7xl"
        style={{
          textShadow:
            "0 3px 0 rgba(0,0,0,0.92), 0 0 18px rgba(212,161,138,0.72), 0 0 34px rgba(0,0,0,0.8)",
          WebkitTextStroke: "1.5px rgba(0,0,0,0.9)",
          willChange: "transform",
        }}
      >
        {names[nameIndex % names.length]}
      </span>
    </div>
  );
}

export function NameCloud({
  participants,
  isDrawing = false,
}: {
  participants: ParticipantItem[];
  isDrawing?: boolean;
}) {
  const names = participants.slice(-120);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {names.map((participant, index) => {
        const seed = hashString(
          `${participant.id}:${participant.name}:${index}`,
        );
        const path = dvdBouncePath(seed);
        const duration = (isDrawing ? 14 : 22) + (seed % 11) * 0.8;
        const opacity = isDrawing
          ? [0.08, 0.22, 0.34, 0.24, 0.1]
          : [0, 0.08, 0.18, 0.1, 0];
        const scale = 0.86 + (seed % 8) * 0.04;

        return (
          <motion.span
            key={participant.id}
            initial={{ x: path.x[0], y: path.y[0], opacity: opacity[0], scale }}
            animate={{
              x: path.x,
              y: path.y,
              opacity,
              scale,
              color: path.color,
              filter: isDrawing
                ? ["blur(0px)", "blur(1px)", "blur(0px)"]
                : "blur(0px)",
            }}
            transition={{
              x: {
                duration,
                repeat: Infinity,
                ease: "linear",
                delay: -path.xDelay,
              },
              y: {
                duration: duration * path.yRatio,
                repeat: Infinity,
                ease: "linear",
                delay: -path.yDelay,
              },
              opacity: {
                duration: duration * path.opacityRatio,
                repeat: Infinity,
                ease: "linear",
                delay: -path.opacityDelay,
              },
              color: {
                duration: 3.2 + path.colorOffset,
                repeat: Infinity,
                ease: "linear",
              },
              filter: {
                duration: 1.4 + path.blurOffset,
                repeat: Infinity,
                ease: "linear",
              },
            }}
            className="absolute left-0 top-0 max-w-[18rem] truncate whitespace-nowrap text-xl font-extrabold md:text-4xl"
            style={{
              textShadow:
                "0 0 10px currentColor, 0 0 22px currentColor, 0 2px 10px rgba(0,0,0,0.55)",
              WebkitTextStroke: "0.35px rgba(255,255,255,0.28)",
            }}
          >
            {participant.name}
          </motion.span>
        );
      })}
    </div>
  );
}

function hashString(value: string): number {
  return Array.from(value).reduce((hash, char) => {
    return (hash * 31 + char.charCodeAt(0)) >>> 0;
  }, 7);
}

interface DvdRoute {
  x: string[];
  y: string[];
  color: string[];
  yRatio: number;
  opacityRatio: number;
  xDelay: number;
  yDelay: number;
  opacityDelay: number;
  colorOffset: number;
  blurOffset: number;
}

function dvdBouncePath(seed: number): DvdRoute {
  const xMin = `${1 + (seed % 10)}vw`;
  const xMidA = `${20 + ((seed >> 2) % 22)}vw`;
  const xMidB = `${46 + ((seed >> 5) % 18)}vw`;
  const xMax = `${62 + ((seed >> 8) % 24)}vw`;
  const yMin = `${3 + ((seed >> 11) % 14)}vh`;
  const yMidA = `${24 + ((seed >> 14) % 18)}vh`;
  const yMidB = `${48 + ((seed >> 17) % 18)}vh`;
  const yMax = `${72 + ((seed >> 20) % 17)}vh`;
  const route = Math.abs(seed) % 12;
  const colorSet = [
    ["#d4a18a", "#ffffff", "#bad3be", "#d4a18a"],
    ["#ffffff", "#d4a18a", "#f1f3ee", "#ffffff"],
    ["#a8c5ae", "#d4a18a", "#ffffff", "#a8c5ae"],
  ][Math.abs(seed) % 3] ?? ["#d4a18a", "#ffffff", "#bad3be", "#d4a18a"];

  const routes: Array<{ x: string[]; y: string[] }> = [
    {
      x: [xMin, xMax, xMidA, xMax, xMin, xMidB],
      y: [yMin, yMax, yMidA, yMin, yMidB, yMax],
    },
    {
      x: [xMax, xMidB, xMin, xMidA, xMax, xMin],
      y: [yMidB, yMin, yMax, yMidA, yMin, yMidB],
    },
    {
      x: [xMin, xMidB, xMax, xMidA, xMin],
      y: [yMax, yMidA, yMin, yMidB, yMax],
    },
    {
      x: [xMax, xMidA, xMin, xMidB, xMax],
      y: [yMin, yMidB, yMax, yMidA, yMin],
    },
    {
      x: [xMin, xMidA, xMax, xMin, xMidB, xMax],
      y: [yMidA, yMax, yMidB, yMin, yMax, yMidA],
    },
    {
      x: [xMax, xMidB, xMin, xMax, xMidA, xMin],
      y: [yMax, yMidB, yMin, yMidA, yMax, yMin],
    },
    {
      x: [xMidA, xMin, xMax, xMidB, xMin, xMax],
      y: [yMin, yMidB, yMax, yMidA, yMax, yMin],
    },
    {
      x: [xMidB, xMax, xMin, xMidA, xMax, xMin],
      y: [yMax, yMidA, yMin, yMidB, yMin, yMax],
    },
    {
      x: [xMin, xMidB, xMidA, xMax, xMin],
      y: [yMidB, yMin, yMax, yMidA, yMidB],
    },
    {
      x: [xMax, xMidA, xMidB, xMin, xMax],
      y: [yMidA, yMax, yMin, yMidB, yMidA],
    },
    {
      x: [xMidA, xMax, xMin, xMidB, xMidA],
      y: [yMax, yMin, yMidA, yMidB, yMax],
    },
    {
      x: [xMidB, xMin, xMax, xMidA, xMidB],
      y: [yMin, yMax, yMidB, yMidA, yMin],
    },
  ];

  const selectedRoute = routes[route] ?? routes[0]!;

  return {
    x: selectedRoute.x,
    y: selectedRoute.y,
    color: colorSet,
    yRatio: 0.74 + ((seed >> 4) % 10) * 0.07,
    opacityRatio: 0.62 + ((seed >> 7) % 8) * 0.08,
    xDelay: ((seed >> 10) % 140) / 10,
    yDelay: ((seed >> 13) % 170) / 10,
    opacityDelay: ((seed >> 16) % 90) / 10,
    colorOffset: ((seed >> 19) % 9) * 0.25,
    blurOffset: ((seed >> 22) % 7) * 0.18,
  };
}

function FieldLabel({ label }: { label: string }) {
  return (
    <label className="mb-2 block text-sm font-semibold text-[var(--color-text-secondary)]">
      {label}
    </label>
  );
}

function inputClass(extra = "") {
  return `w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card-bg)] px-3 py-3 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-text-secondary)] focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/20 disabled:cursor-not-allowed disabled:opacity-60 ${extra}`.trim();
}

function iconButtonClass() {
  return "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] text-[var(--color-text)] transition hover:bg-[var(--color-card-hover)] disabled:cursor-not-allowed disabled:opacity-60";
}
