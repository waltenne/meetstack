import { Archive, Pencil } from "lucide-react";
import { Button, Input, Textarea, DialogTitle } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { STAGE_LABELS, formatCurrency } from "./crmDisplay.js";
import { CrmDialog, DialogActions, ConfirmAction } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function OrganizationDetails({ model }: { model: CrmModel }) {
  const {
    setTab,
    events,
    selectedEventId,
    contacts,
    sponsorships,
    setSelectedContact,
    setEditingContact,
    selectedOrg,
    setSelectedOrg,
    editingOrg,
    setEditingOrg,
    editOrgForm,
    setEditOrgForm,
    setSpView,
    setNewSpOrgId,
    setActMode,
    setActOrgId,
    loadAll,
    showToast,
    showError,
  } = model;
  if (!selectedOrg) return null;
  return (
    <CrmDialog drawer onClose={() => setSelectedOrg(null)}>
      {" "}
      <div className="flex items-center justify-between pr-8 pb-3 border-b border-border">
        <DialogTitle className="pr-8">{selectedOrg.name}</DialogTitle>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            type="button"
            title="Editar organização"
            onClick={() => {
              setEditOrgForm({
                name: selectedOrg.name,
                website: selectedOrg.website || "",
                notes: selectedOrg.notes || "",
              });
              setEditingOrg((v) => !v);
            }}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
          >
            <Pencil className="w-4 h-4" />
          </Button>
          <ConfirmAction
            name={selectedOrg.name}
            title="Arquivar organização"
            onConfirm={async () => {
              try {
                await crmApi.archiveOrganization(selectedOrg.id);
                setSelectedOrg(null);
                showToast("Organização arquivada.");
                await loadAll(selectedEventId || undefined);
              } catch (err) {
                showError(
                  err instanceof Error
                    ? err.message
                    : "Não foi possível arquivar.",
                );
              }
            }}
          >
            <Archive className="w-4 h-4" />
          </ConfirmAction>
        </div>
      </div>
      {editingOrg ? (
        <div className="space-y-2.5 text-xs">
          <Input
            type="text"
            value={editOrgForm.name}
            onChange={(e) =>
              setEditOrgForm((p) => ({ ...p, name: e.target.value }))
            }
            placeholder="Nome"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Input
            type="text"
            value={editOrgForm.website}
            onChange={(e) =>
              setEditOrgForm((p) => ({ ...p, website: e.target.value }))
            }
            placeholder="Site"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Textarea
            value={editOrgForm.notes}
            onChange={(e) =>
              setEditOrgForm((p) => ({ ...p, notes: e.target.value }))
            }
            placeholder="Observações"
            rows={2}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <DialogActions
            onConfirm={async () => {
              const updated = await crmApi.updateOrganization(
                selectedOrg.id,
                editOrgForm,
              );
              setSelectedOrg(updated);
              setEditingOrg(false);
              showToast("Organização atualizada.");
              await loadAll(selectedEventId || undefined);
            }}
            label="Salvar"
            onCancel={() => setEditingOrg(false)}
          />
        </div>
      ) : (
        selectedOrg.website && (
          <div className="text-xs text-muted-foreground">
            Site: {selectedOrg.website}
          </div>
        )
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={() => {
            setNewSpOrgId(selectedOrg.id);
            setSpView("list");
            setSelectedOrg(null);
            setTab("sponsorships");
          }}
          className="px-3 py-1.5 rounded-lg bg-primary/15 text-primary border border-primary/30 text-xs font-semibold"
        >
          Nova oportunidade para próxima edição
        </Button>
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={() => {
            setActOrgId(selectedOrg.id);
            setActMode("schedule");
            setSelectedOrg(null);
            setTab("activities");
          }}
          className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-semibold"
        >
          Agendar atividade
        </Button>
      </div>
      <div className="space-y-2">
        <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
          Contatos vinculados
        </div>
        {contacts
          .filter((c) => c.organizationId === selectedOrg.id)
          .map((c) => (
            <Button
              size="sm"
              variant="ghost"
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedOrg(null);
                setSelectedContact(c);
                setEditingContact(false);
              }}
              className="w-full h-auto text-left p-2.5 rounded-xl bg-background border border-border text-xs hover:border-primary/40 flex items-center justify-between"
            >
              <span>{c.name}</span>
              <span className="text-primary font-mono">Ver ficha →</span>
            </Button>
          ))}
      </div>
      <div className="space-y-2">
        <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
          Patrocínios entre edições
        </div>
        {sponsorships
          .filter((s) => s.organizationId === selectedOrg.id)
          .map((s) => {
            const ev = events.find((e) => e.id === s.eventEditionId);
            return (
              <div
                key={s.id}
                className="p-2.5 rounded-xl bg-background border border-border text-xs"
              >
                <div className="font-semibold text-foreground">
                  {ev?.label} · {STAGE_LABELS[s.stage]}
                </div>
                <div className="text-muted-foreground">
                  Proposto: {formatCurrency(s.proposedAmount, s.currency)}
                  {s.stage === "confirmed" &&
                    ` · Confirmado: ${formatCurrency(s.confirmedAmount, s.currency)}`}
                </div>
              </div>
            );
          })}
      </div>
    </CrmDialog>
  );
}
