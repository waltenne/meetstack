import { Input, DialogTitle } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { CrmDialog, DialogActions } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function LostOpportunity({ model }: { model: CrmModel }) {
  const { selectedEventId, lostPrompt, setLostPrompt, loadAll, showToast } =
    model;
  if (!lostPrompt) return null;
  return (
    <CrmDialog onClose={() => setLostPrompt(null)}>
      {" "}
      <DialogTitle className="pr-8">
        Encerrar oportunidade sem acordo
      </DialogTitle>
      <div className="space-y-1">
        <label className="text-xs font-mono text-muted-foreground">
          Motivo do encerramento (opcional)
        </label>
        <Input
          type="text"
          value={lostPrompt.reason}
          onChange={(e) =>
            setLostPrompt({ ...lostPrompt, reason: e.target.value })
          }
          placeholder="Ex: Orçamento fechado para este trimestre"
          className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
        />
      </div>
      <DialogActions
        onCancel={() => setLostPrompt(null)}
        onConfirm={async () => {
          await crmApi.updateSponsorshipStage(lostPrompt.spId, {
            stage: "closed_lost",
            actor: "Equipe",
            lostReason: lostPrompt.reason.trim() || undefined,
          });
          setLostPrompt(null);
          showToast("Oportunidade encerrada sem acordo.");
          await loadAll(selectedEventId || undefined);
        }}
        label="Confirmar encerramento"
      />
    </CrmDialog>
  );
}
