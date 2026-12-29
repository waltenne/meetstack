import { Input, DialogTitle } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { CrmDialog, DialogActions } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function CompleteActivity({ model }: { model: CrmModel }) {
  const {
    selectedEventId,
    completeModal,
    setCompleteModal,
    loadAll,
    showToast,
  } = model;
  if (!completeModal) return null;
  return (
    <CrmDialog onClose={() => setCompleteModal(null)}>
      {" "}
      <DialogTitle className="pr-8">
        Concluir atividade: {completeModal.act.subject}
      </DialogTitle>
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <label className="font-mono text-muted-foreground">Resultado *</label>
          <Input
            type="text"
            value={completeModal.outcome}
            onChange={(e) =>
              setCompleteModal({
                ...completeModal,
                outcome: e.target.value,
              })
            }
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="font-mono text-muted-foreground">
            Agendar próximo acompanhamento (opcional)
          </label>
          <Input
            type="text"
            value={completeModal.nextSubject}
            onChange={(e) =>
              setCompleteModal({
                ...completeModal,
                nextSubject: e.target.value,
              })
            }
            placeholder="Ex: Cobrar assinatura do contrato"
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        {completeModal.nextSubject.trim() && (
          <div className="space-y-1">
            <label className="font-mono text-muted-foreground">
              Prazo do próximo acompanhamento
            </label>
            <Input
              type="date"
              value={completeModal.nextDueDate}
              onChange={(e) =>
                setCompleteModal({
                  ...completeModal,
                  nextDueDate: e.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
            />
          </div>
        )}
      </div>
      <DialogActions
        onCancel={() => setCompleteModal(null)}
        onConfirm={async () => {
          if (!completeModal.outcome.trim()) return;
          await crmApi.completeActivity(completeModal.act.id, {
            outcome: completeModal.outcome.trim(),
            nextSubject: completeModal.nextSubject.trim() || undefined,
            nextDueDate: completeModal.nextDueDate || undefined,
            owner: completeModal.act.owner,
          });
          setCompleteModal(null);
          showToast("Atividade concluída.");
          await loadAll(selectedEventId || undefined);
        }}
        label="Confirmar conclusão"
      />
    </CrmDialog>
  );
}
