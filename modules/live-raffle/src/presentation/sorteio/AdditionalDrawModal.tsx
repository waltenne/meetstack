import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@meetstack/ui";
import { Loader2, Shuffle } from "lucide-react";
import { FieldLabel, inputClass } from "./formHelpers.js";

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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose();
      }}
    >
      <DialogContent
        className="max-w-md border-[var(--color-border)] bg-[var(--color-card-bg)] text-[var(--color-text)]"
        closeLabel="Fechar"
      >
        <DialogHeader>
          <span className="eyebrow">Nova rodada</span>
          <DialogTitle className="mt-1 text-2xl font-extrabold">
            Novo Sorteio
          </DialogTitle>
          <DialogDescription className="sr-only">
            Configure a quantidade de ganhadores e regras para a nova rodada.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2">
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

        <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-sm font-semibold text-[var(--color-text)]">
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

        <div className="mt-2 grid grid-cols-3 gap-2">
          <SummaryMetric label="Inscritos" value={participantsCount} />
          <SummaryMetric label="Já sorteados" value={winnersCount} />
          <SummaryMetric label="Elegíveis" value={eligibleParticipantsCount} />
        </div>

        {limitedByEligible && (
          <p className="mt-2 rounded-lg border border-[var(--color-primary)] bg-[var(--color-badge-bg)] px-3 py-2 text-sm font-semibold text-[var(--color-text)]">
            Há apenas {eligibleParticipantsCount} participante
            {eligibleParticipantsCount !== 1 ? "s" : ""} elegível
            {eligibleParticipantsCount !== 1 ? "s" : ""}. O sorteio será
            limitado a esse total.
          </p>
        )}

        <DialogFooter className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
            className="secondary-cta h-12 w-full"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={loading || eligibleParticipantsCount < 1}
            className="primary-cta h-12 w-full gap-2"
          >
            {loading ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Shuffle size={18} />
            )}
            Sortear
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
