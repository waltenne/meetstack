import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { Crown, Loader2, QrCode, Sparkles, Trophy } from "lucide-react";
import { getWinnerPosition, winnerPositionLabel } from "../sorteioClient.js";
import type { ParticipantItem, WinnerItem } from "./types.js";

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
