import React from "react";
import { useTranslation } from "react-i18next";
import { Check, AlertCircle, Loader2 } from "lucide-react";
import { Badge, cn } from "@meetstack/ui";
import type { SettingsScope } from "@meetstack/contracts";
import type { SaveStatus } from "../../context/UserPreferencesContext.js";

export function SettingsScopeBadge({ scope }: { scope: SettingsScope }) {
  const { t } = useTranslation("settings");
  const styles: Record<SettingsScope, string> = {
    USER: "bg-primary/10 text-primary border-primary/20",
    WORKSPACE: "bg-sky-500/10 text-sky-500 border-sky-500/20",
    SYSTEM: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    RUNTIME: "bg-muted text-muted-foreground border-border",
  };
  const labels: Record<SettingsScope, string> = {
    USER: t("settings:scopes.USER", "Pessoal"),
    WORKSPACE: t("settings:scopes.WORKSPACE", "Workspace"),
    SYSTEM: t("settings:scopes.SYSTEM", "Sistema"),
    RUNTIME: t("settings:scopes.RUNTIME", "Runtime"),
  };

  return (
    <Badge
      variant="outline"
      className={cn("text-[10px] font-medium px-1.5 py-0", styles[scope])}
    >
      {labels[scope]}
    </Badge>
  );
}

export function SettingsSaveIndicator({ status }: { status: SaveStatus }) {
  const { t } = useTranslation("settings");
  if (status === "idle") return null;

  return (
    <div
      data-testid="settings-save-indicator"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-opacity duration-200",
        status === "saving" &&
          "bg-muted/60 text-muted-foreground border-border",
        status === "saved" &&
          "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        status === "error" && "bg-rose-500/10 text-rose-500 border-rose-500/20",
      )}
    >
      {status === "saving" && <Loader2 className="w-3 h-3 animate-spin" />}
      {status === "saved" && <Check className="w-3 h-3" />}
      {status === "error" && <AlertCircle className="w-3 h-3" />}
      <span>
        {status === "saving"
          ? t("settings:saveStatus.saving", "Salvando...")
          : status === "saved"
            ? t("settings:saveStatus.saved", "Salvo")
            : t("settings:saveStatus.error", "Falha ao salvar")}
      </span>
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  scope,
  children,
}: {
  title: string;
  description?: string;
  scope?: SettingsScope;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="pb-2 border-b border-border/60">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {scope && <SettingsScopeBadge scope={scope} />}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <div className="divide-y divide-border/50 rounded-xl border border-border bg-card/50">
        {children}
      </div>
    </section>
  );
}

export function SettingsRow({
  settingKey,
  highlighted,
  title,
  description,
  scope,
  children,
}: {
  settingKey?: string;
  highlighted?: boolean;
  title: string;
  description?: string;
  scope?: SettingsScope;
  children: React.ReactNode;
}) {
  return (
    <div
      id={settingKey ? `setting-${settingKey}` : undefined}
      data-testid={settingKey ? `setting-row-${settingKey}` : undefined}
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 transition-colors duration-200",
        highlighted && "bg-primary/10 ring-1 ring-inset ring-primary/40",
      )}
      style={{
        paddingTop: "var(--settings-row-py, 0.875rem)",
        paddingBottom: "var(--settings-row-py, 0.875rem)",
      }}
    >
      <div className="space-y-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{title}</span>
          {scope && <SettingsScopeBadge scope={scope} />}
        </div>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0 flex items-center">{children}</div>
    </div>
  );
}
