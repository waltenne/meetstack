import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Copy,
  Crown,
  History,
  Loader2,
  PartyPopper,
  QrCode,
  RefreshCw,
  Shuffle,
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

export interface ToastMessage {
  text: string;
  type: "success" | "warning" | "error" | "info";
}

export function Toast({ message }: { message: ToastMessage }) {
  const tone = {
    success: "border-[var(--color-accent)] bg-[var(--color-card-bg)] text-[var(--color-text)]",
    warning: "border-[var(--color-primary)] bg-[var(--color-card-bg)] text-[var(--color-text)]",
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
            {loading ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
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
              <h2 className="font-bold leading-tight text-[var(--color-text)]">Participar</h2>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Entre com o código exibido no telão.
              </p>
            </div>
          </div>

          <div>
            <FieldLabel label="Código do sorteio" />
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <input
                type="text"
                value={manualCode}
                onChange={(event) => setManualCode(normalizeCode(event.target.value))}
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
}) {
  const { t } = useTranslation(["raffle", "common"]);
  const latestRound = drawRounds?.length > 0 ? drawRounds[drawRounds.length - 1] : null;
  const visibleWinners = sortWinnersByPosition(
    lastWinners.length > 0 ? lastWinners : latestRound?.winners || winners,
  );
  const drawFinished = session?.status === "drawn" || winners.length > 0;

  return (
    <motion.main
      variants={screenVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className="relative min-h-screen overflow-hidden bg-[linear-gradient(180deg,var(--color-background),var(--color-card-bg))] px-4 py-5 text-[var(--color-text)]"
    >
      <NameCloud participants={participants} isDrawing={isDrawing} />
      {isDrawing && <BouncingDrawName participants={participants} />}

      <div className="relative z-10 mx-auto grid min-h-[calc(100vh-40px)] max-w-7xl gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-stretch">
        <section className="flex min-h-[calc(100vh-40px)] flex-col items-center justify-center p-5 text-center md:p-8">
          <AnimatePresence mode="wait">
            {isDrawing ? (
              <DrawingStage key="drawing" participants={participants} />
            ) : drawFinished && visibleWinners.length > 0 ? (
              <WinnerStage key="winners" winners={visibleWinners} />
            ) : (
              <EntryStage
                key="entry"
                qrCodeUrl={qrCodeUrl}
                code={session?.code}
                participantsCount={participants.length}
              />
            )}
          </AnimatePresence>
        </section>

        <aside className="flex items-center justify-center p-5 xl:min-h-[calc(100vh-40px)]">
          <div data-sorteio-obstacle="true" className="sorteio-control-panel w-full max-w-xs">
            <div className="mt-6">
              <FieldLabel label={t("raffle:numberOfWinners", "Quantidade de ganhadores")} />
              <select
                value={winnersCount}
                onChange={(event) => setWinnersCount?.(Number(event.target.value))}
                className={inputClass("h-12 font-bold")}
                disabled={!session || isDrawing || drawFinished}
              >
                {WINNER_OPTIONS.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onDraw}
              disabled={!session || isDrawing || drawFinished || loadingAction === "draw"}
              className="primary-cta mt-3 h-12 w-full gap-3 text-base disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingAction === "draw" || isDrawing ? (
                <Loader2 className="animate-spin" size={22} />
              ) : (
                <Shuffle size={22} />
              )}
              {isDrawing ? t("raffle:drawing", "Sorteando") : t("raffle:drawButton", "Sortear")}
            </button>

            <button type="button" onClick={onCopy} className="secondary-cta mt-3 h-12 w-full gap-2">
              <Copy size={18} />
              {t("raffle:copyLink", "Copiar link")}
            </button>

            {drawFinished && onOpenNewDraw && (
              <button
                type="button"
                onClick={onOpenNewDraw}
                disabled={!session || isDrawing || loadingAction === "draw"}
                className="primary-cta mt-3 h-12 w-full gap-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Shuffle size={18} />
                {t("raffle:drawAgain", "Sortear novamente")}
              </button>
            )}

            {drawFinished && onFinishDraw && (
              <button
                type="button"
                onClick={onFinishDraw}
                disabled={loadingAction === "delete"}
                className="secondary-cta mt-3 h-12 w-full gap-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingAction === "delete" ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <RefreshCw size={18} />
                )}
                {t("raffle:clearHistory", "Voltar aos sorteios")}
              </button>
            )}

            {drawRounds?.length > 0 && <DrawHistory rounds={drawRounds} />}
          </div>
        </aside>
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
            setExcludePreviousWinners={(val) => setExcludePreviousWinners?.(val)}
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
  const limitedByEligible = eligibleParticipantsCount > 0 && requestedCount > eligibleParticipantsCount;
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
          <input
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
            onChange={(event) => setExcludePreviousWinners(event.target.checked)}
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
            {eligibleParticipantsCount !== 1 ? "s" : ""}. O sorteio será limitado a esse total.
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
            {loading ? <Loader2 className="animate-spin" size={18} /> : <Shuffle size={18} />}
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
      <div className="text-xl font-extrabold text-[var(--color-accent)]">{value}</div>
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
                {round.winners?.length || 0} ganhador{round.winners?.length === 1 ? "" : "es"}
              </span>
            </div>
            <ol className="mt-2 space-y-1 text-sm text-[var(--color-text-secondary)]">
              {(round.winners || []).map((winner, winnerIndex) => (
                <li
                  key={winner.drawId || `${winner.id}-${winnerIndex}`}
                  className="flex gap-2"
                >
                  <span className="font-bold text-[var(--color-accent)]">
                    {winnerPositionLabel(winner.roundPosition || winnerIndex + 1)}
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
}: {
  qrCodeUrl: string;
  code?: string;
  participantsCount: number;
}) {
  const { t } = useTranslation(["raffle", "common"]);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="flex w-full flex-col items-center"
    >
      <div className="mb-5 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
        <QrCode size={18} className="text-[var(--color-accent)]" />
        <span>{t("raffle:scanToJoinMobile", "Entrada · Participe pelo Celular")}</span>
      </div>

      {qrCodeUrl ? (
        <motion.div
          data-sorteio-obstacle="true"
          animate={{
            boxShadow: [
              "0 0 0 rgba(0,0,0,0)",
              "0 0 44px rgba(212,161,138,0.22)",
              "0 0 0 rgba(0,0,0,0)",
            ],
          }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          className="w-full max-w-[440px] overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
        >
          <img src={qrCodeUrl} alt={`QR Code do sorteio ${code}`} className="h-auto w-full" />
        </motion.div>
      ) : (
        <div className="aspect-square w-full max-w-[440px] animate-pulse rounded-2xl bg-[var(--color-badge-bg)]" />
      )}

      <div className="mt-7">
        <div className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
          {t("common:code", "Código de acesso")}
        </div>
        <motion.div
          data-sorteio-obstacle="true"
          animate={{ opacity: [0.9, 1, 0.9], scale: [1, 1.01, 1] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          className="mt-2 font-mono text-4xl font-extrabold tracking-[0.24em] text-[var(--color-accent)] md:text-6xl"
        >
          {code || "------"}
        </motion.div>
      </div>

      <ParticipantCount value={participantsCount} />
    </motion.div>
  );
}

export function DrawingStage({ participants }: { participants: ParticipantItem[] }) {
  const { t } = useTranslation(["raffle", "common"]);
  const names = participants.slice(-24);
  const reels =
    names.length > 0
      ? [names, [...names].reverse(), [...names.slice(4), ...names.slice(0, 4)]]
      : [];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, filter: "blur(8px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: 1.02, filter: "blur(8px)" }}
      className="flex w-full max-w-3xl flex-col items-center"
    >
      <motion.div
        data-sorteio-obstacle="true"
        animate={{ opacity: [0.72, 1, 0.72], scale: [1, 1.06, 1] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-badge-bg)] text-[var(--color-accent)] shadow-[0_0_40px_rgba(212,161,138,0.25)]"
      >
        <Sparkles size={30} />
      </motion.div>

      <h2
        data-sorteio-obstacle="true"
        className="mt-6 text-3xl font-extrabold uppercase tracking-wide text-[var(--color-text)] md:text-6xl"
      >
        {t("raffle:drawing", "Sorteando")}
      </h2>

      <div
        data-sorteio-obstacle="true"
        className="mt-7 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-[var(--color-badge-bg)]"
      >
        <motion.div
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: 5, ease: "easeInOut" }}
          className="h-full rounded-full bg-[var(--color-accent)]"
        />
      </div>

      {reels.length > 0 && (
        <div
          data-sorteio-obstacle="true"
          className="relative mt-8 w-full overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card-bg)]/55 py-4 shadow-[0_0_48px_rgba(212,161,138,0.12)]"
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[var(--color-card-bg)] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[var(--color-card-bg)] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-px bg-[var(--color-accent)]/35" />

          {reels.map((reel, rowIndex) => (
            <motion.div
              key={`reel-${rowIndex}`}
              animate={{
                x: rowIndex % 2 === 0 ? ["0%", "-50%"] : ["-50%", "0%"],
              }}
              transition={{
                duration: 1.25 + rowIndex * 0.2,
                repeat: Infinity,
                ease: "linear",
              }}
              className="flex w-max gap-3 py-1"
            >
              {[...reel, ...reel].map((participant, index) => (
                <span
                  key={`${rowIndex}-${participant.id}-${index}`}
                  className="min-w-40 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]/80 px-4 py-2 text-center text-lg font-extrabold text-[var(--color-text)] shadow-sm md:min-w-52 md:text-2xl"
                >
                  {participant.name}
                </span>
              ))}
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function WinnerStage({ winners }: { winners: WinnerItem[] }) {
  const { t } = useTranslation(["raffle", "common"]);
  const compact = winners.length > 4;
  const dense = winners.length > 6;
  const gridClass = compact ? "mx-auto grid max-w-5xl gap-3 sm:grid-cols-2" : "grid gap-3";
  const cardClass = compact
    ? `grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-[var(--color-primary)] px-4 ${
        dense ? "py-3" : "py-4"
      } text-[var(--color-button-text)] shadow-[0_0_42px_rgba(212,161,138,0.22)]`
    : "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-xl bg-[var(--color-primary)] px-5 py-5 text-[var(--color-button-text)] shadow-[0_0_42px_rgba(212,161,138,0.22)]";
  const badgeClass = compact
    ? `flex ${
        dense ? "h-10 min-w-10 text-lg" : "h-12 min-w-12 text-xl"
      } items-center justify-center rounded-lg border-2 border-white/75 px-2 font-extrabold`
    : "flex h-12 min-w-12 items-center justify-center rounded-lg border-2 border-white/75 px-3 text-xl font-extrabold md:h-16 md:min-w-16 md:text-3xl";
  const nameClass = compact
    ? `min-w-0 truncate text-center font-extrabold ${
        dense ? "text-xl md:text-3xl" : "text-2xl md:text-4xl"
      }`
    : "min-w-0 truncate text-center text-3xl font-extrabold md:text-6xl";
  const crownSize = compact ? (dense ? 30 : 34) : 42;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -24 }}
      className={compact ? "w-full max-w-5xl" : "w-full max-w-4xl"}
    >
      <div
        className={`${
          dense ? "mb-4" : "mb-6"
        } flex items-center justify-center gap-2 text-[var(--color-accent)]`}
      >
        <Trophy size={28} />
        <span className="text-sm font-bold uppercase tracking-wide">
          {t("raffle:winners", "Resultado")}
        </span>
      </div>
      <div className={gridClass}>
        {winners.map((winner, index) => (
          <motion.div
            data-sorteio-obstacle="true"
            key={winner.drawId || `${winner.id}-${winner.roundNumber || 1}-${index}`}
            initial={{ scale: 0.94, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ delay: index * 0.12, type: "spring", stiffness: 110, damping: 14 }}
            className={cardClass}
          >
            <span className={badgeClass}>
              {winnerPositionLabel(getWinnerPosition(winner, index))}
            </span>
            <span className={nameClass}>{winner.name}</span>
            <Crown size={crownSize} />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

function ParticipantCount({ value }: { value: number }) {
  const { t } = useTranslation(["raffle", "common"]);
  return (
    <div className="mt-8 text-center">
      <div className="text-4xl font-extrabold text-[var(--color-accent)] md:text-6xl">{value}</div>
      <div className="mt-1 text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
        {t("common:participants", "Participantes")}
      </div>
      <div className="mt-0.5 text-xs text-[var(--color-text-secondary)] font-medium flex items-center justify-center gap-1">
        <span>{value}</span>
        <span>{t("raffle:enrolled", "inscritos")}</span>
      </div>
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
            <span className="eyebrow">{t("common:participants", "Participante")}</span>
            <h1 className="mt-3 text-3xl font-extrabold text-[var(--color-text)]">
              {t("raffle:participantPageTitle", "Entrar no sorteio")}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <input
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
              <input
                type="text"
                value={manualCode}
                onChange={(event) => setManualCode(normalizeCode(event.target.value))}
                className={`${inputClass()} font-mono uppercase tracking-[0.18em]`}
                maxLength={6}
                placeholder="6SXM9H"
                required
              />
              <button type="submit" className={iconButtonClass()} aria-label="Carregar sorteio">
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
              <FieldLabel label={t("raffle:participantNameLabel", "Seu nome")} />
              <input
                type="text"
                value={participantName}
                onChange={(event) => setParticipantName(event.target.value)}
                className={inputClass()}
                maxLength={80}
                placeholder={t("raffle:participantNamePlaceholder", "Ex.: Ana Clara")}
                disabled={!activeCode || (session?.status === "drawing" || session?.status === "drawn" || session?.status === "closed")}
                required
              />
            </div>
            <button
              type="submit"
              disabled={!activeCode || (session?.status === "drawing" || session?.status === "drawn" || session?.status === "closed") || loadingAction === "join"}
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
        <CheckCircle2 className="mx-auto text-[var(--color-accent)]" size={44} />
        <div className="mt-2 text-sm font-bold text-emerald-400">
          {t("raffle:youAreIn", "Inscrição Confirmada!")}
        </div>
        <h2 className="mt-2 text-2xl font-extrabold text-[var(--color-text)]">
          {participant.name}
        </h2>
        <p className="mt-2 text-[var(--color-text-secondary)]">
          {t("raffle:waitOnScreen", "Nome confirmado. Aguarde o sorteio no telão.")}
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
          <PartyPopper className="mx-auto text-[var(--color-accent)]" size={52} />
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
          <XCircle className="mx-auto text-[var(--color-text-secondary)]" size={52} />
          <h2 className="mt-4 text-3xl font-extrabold text-[var(--color-text)]">
            {t("raffle:notThisTime", "Não foi dessa vez")}
          </h2>
        </>
      )}
      <p className="mt-2 text-[var(--color-text-secondary)]">{participant.name}</p>
    </motion.div>
  );
}

export function BouncingDrawName({ participants }: { participants: ParticipantItem[] }) {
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
    let obstacles: Array<{ left: number; top: number; right: number; bottom: number }> = [];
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
          const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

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

        const resolved = resolveObstacleCollisions({ x: nextX, y: nextY }, size, maxX, maxY);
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
        const seed = hashString(`${participant.id}:${participant.name}:${index}`);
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
              filter: isDrawing ? ["blur(0px)", "blur(1px)", "blur(0px)"] : "blur(0px)",
            }}
            transition={{
              x: { duration, repeat: Infinity, ease: "linear", delay: -path.xDelay },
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
              color: { duration: 3.2 + path.colorOffset, repeat: Infinity, ease: "linear" },
              filter: { duration: 1.4 + path.blurOffset, repeat: Infinity, ease: "linear" },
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
