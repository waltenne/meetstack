import { Button } from "@meetstack/ui";
import { Ban, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
export function ParticipantActions({
  name,
  busy,
  compact = false,
  onModerate,
}: {
  name: string;
  busy: boolean;
  compact?: boolean;
  onModerate: (block: boolean) => void;
}) {
  const { t } = useTranslation(["quiz", "common"]);
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <Button
        variant="outline"
        type="button"
        onClick={() => void onModerate(false)}
        disabled={busy}
        title={t("quiz:lobby.removeParticipant", "Remover participante")}
        aria-label={t("quiz:lobby.removeParticipantAria", "Remover {{name}}", {
          name,
        })}
        className="h-auto items-center gap-1 px-2.5 py-1.5 rounded-md bg-background text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-50"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {!compact && t("quiz:lobby.remove", "Remover")}
      </Button>
      <Button
        variant="ghost"
        type="button"
        onClick={() => void onModerate(true)}
        disabled={busy}
        title={t("quiz:lobby.blockParticipant", "Bloquear participante")}
        aria-label={t("quiz:lobby.blockParticipantAria", "Bloquear {{name}}", {
          name,
        })}
        className="h-auto items-center gap-1 px-2.5 py-1.5 rounded-md border border-destructive/30 bg-destructive/10 text-xs font-medium text-destructive hover:bg-destructive/20 disabled:opacity-50"
      >
        <Ban className="w-3.5 h-3.5" />
        {!compact && t("quiz:lobby.block", "Bloquear")}
      </Button>
    </div>
  );
}
