export function FieldLabel({ label }: { label: string }) {
  return (
    <label className="mb-2 block text-sm font-semibold text-[var(--color-text-secondary)]">
      {label}
    </label>
  );
}

export function inputClass(extra = "") {
  return `w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card-bg)] px-3 py-3 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-text-secondary)] focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/20 disabled:cursor-not-allowed disabled:opacity-60 ${extra}`.trim();
}

export function iconButtonClass() {
  return "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-badge-bg)] text-[var(--color-text)] transition hover:bg-[var(--color-card-hover)] disabled:cursor-not-allowed disabled:opacity-60";
}
