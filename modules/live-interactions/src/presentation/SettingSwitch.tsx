import { Switch } from "@meetstack/ui";

export function SettingSwitch({
  compact = false,
  label,
  description,
  checked,
  onChange,
}: {
  compact?: boolean;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div
      className={
        compact
          ? "flex items-start justify-between gap-3 py-1.5"
          : "flex items-center justify-between gap-4 py-3 border-b border-border/60 last:border-b-0"
      }
    >
      <div className="space-y-0.5 min-w-0">
        <div
          className={
            compact
              ? "text-xs font-medium text-foreground"
              : "text-sm font-medium text-foreground"
          }
        >
          {label}
        </div>
        {description && (
          <div
            className={
              compact
                ? "text-[11px] text-muted-foreground leading-snug"
                : "text-xs text-muted-foreground"
            }
          >
            {description}
          </div>
        )}
      </div>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
