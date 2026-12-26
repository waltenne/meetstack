import type { QuizStatus } from "@meetstack/contracts";

export const STATUS_BADGE: Record<
  QuizStatus,
  { labelKey: string; fallback: string; className: string }
> = {
  draft: {
    labelKey: "quiz:status.activeSingle",
    fallback: "Ativo",
    className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/25",
  },
  published: {
    labelKey: "quiz:status.activeSingle",
    fallback: "Ativo",
    className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/25",
  },
  archived: {
    labelKey: "quiz:status.disabled",
    fallback: "Desativado",
    className: "bg-amber-500/10 text-amber-500 border-amber-500/25",
  },
};

export function formatDuration(seconds: number): string {
  if (!seconds) return "—";
  const mins = Math.ceil(seconds / 60);
  return `${mins} min`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
