import { Button, Input } from "@meetstack/ui";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Loader2,
  PartyPopper,
  RefreshCw,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import {
  getWinnerPosition,
  normalizeCode,
  winnerPositionLabel,
} from "../sorteioClient.js";
import {
  screenVariants,
  type ParticipantItem,
  type SessionData,
  type WinnerItem,
} from "./types.js";
import { FieldLabel, iconButtonClass, inputClass } from "./formHelpers.js";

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
              <Button
                type="submit"
                className={iconButtonClass()}
                aria-label="Carregar sorteio"
              >
                <RefreshCw size={18} />
              </Button>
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
            <Button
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
            </Button>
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
