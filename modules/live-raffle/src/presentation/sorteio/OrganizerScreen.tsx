import { Button, Select } from "@meetstack/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Loader2,
  Maximize,
  Minimize,
  RefreshCw,
  Shuffle,
  Sliders,
  Sparkles,
} from "lucide-react";
import {
  sortWinnersByPosition,
  WINNER_OPTIONS,
} from "../sorteioClient.js";
import {
  screenVariants,
  type DrawRoundItem,
  type ParticipantItem,
  type SessionData,
  type TunnelInfo,
  type WinnerItem,
} from "./types.js";
import { DrawHistory } from "./DrawHistory.js";
import { EntryStage, DrawingStage, WinnerStage } from "./StageViews.js";
import { AdditionalDrawModal } from "./AdditionalDrawModal.js";
import { FieldLabel, inputClass } from "./formHelpers.js";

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
              <Button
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
              </Button>
            )}

            <Button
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
            </Button>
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
                <Button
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
                </Button>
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
              <Button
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
              </Button>

              {/* Ações pós-sorteio */}
              {drawFinished && (
                <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
                  {onOpenNewDraw && (
                    <Button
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
                    </Button>
                  )}

                  {onFinishDraw && (
                    <Button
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
                    </Button>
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
