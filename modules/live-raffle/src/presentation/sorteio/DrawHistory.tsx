import { History } from "lucide-react";
import type { DrawRoundItem } from "./types.js";
import { winnerPositionLabel } from "../sorteioClient.js";

export function roundOrdinalLabel(value: number) {
  return `${value}º`;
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
