import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  studioFetch,
} from "@meetstack/ui";
import type {
  AdminFeatureSummary,
  AvailabilityMode,
  FeatureImpact,
} from "@meetstack/contracts";

export function ModuleCriticalConfirmDialog({
  open,
  summary,
  nextMode,
  action = "availability",
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  summary: AdminFeatureSummary | null;
  nextMode?: AvailabilityMode;
  action?: "availability" | "kill-switch";
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
}) {
  const { t } = useTranslation("settings");
  const opener = useRef<HTMLElement | null>(null);
  const [impact, setImpact] = useState<FeatureImpact | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !summary) return;
    let active = true;
    setImpact(null);
    setLoading(true);
    void studioFetch(`/api/admin/features/${summary.definition.key}/impact`, {
      credentials: "include",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const value = (await response.json()) as FeatureImpact;
        if (active) setImpact(value);
      })
      .catch(() => {
        if (active) setImpact(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, summary]);

  if (!summary) return null;
  const targetLabel =
    action === "kill-switch"
      ? t("settings:modules.confirm.killSwitch", "ativar o kill switch")
      : t(
          `settings:modules.modes.${nextMode ?? "DISABLED"}`,
          nextMode ?? "alterar a disponibilidade",
        );
  const risk =
    impact?.riskLevel ??
    (summary.definition.isSystemCritical ? "CRITICAL" : "MEDIUM");
  const description = [
    t(
      "settings:modules.confirm.description",
      `Você está prestes a ${targetLabel} para ${summary.definition.name}.`,
      {
        action: targetLabel,
        name: summary.definition.name,
      },
    ),
    `${t("settings:modules.confirm.risk", "Risco")}: ${risk}`,
    `${t("settings:modules.confirm.dependents", "Dependentes")}: ${impact?.transitiveDependents.length ?? "—"}`,
    `${t("settings:modules.confirm.sessions", "Sessões ativas")}: ${impact?.activeSessionsCount ?? summary.activeSessionsCount}`,
    `${t("settings:modules.confirm.overrides", "Overrides")}: ${impact?.workspaceOverridesCount ?? summary.workspaceOverrides.length}`,
    loading
      ? t("settings:modules.confirm.loadingImpact", "Calculando impacto...")
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        role="alertdialog"
        hideCloseButton
        className="max-w-md"
        onOpenAutoFocus={() => {
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <DialogTitle>
          {t(
            "settings:modules.confirm.title",
            "Confirmar alteração operacional",
          )}
        </DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("common:cancel", "Cancelar")}
          </Button>
          <Button size="sm" disabled={loading} onClick={() => void onConfirm()}>
            {loading
              ? "..."
              : t("settings:modules.confirm.confirm", "Confirmar alteração")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
