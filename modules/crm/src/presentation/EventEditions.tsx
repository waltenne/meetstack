import { Trash2 } from "lucide-react";
import { Button, Input, DialogTitle, EmptyState } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { CrmDialog, ConfirmAction } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function EventEditions({ model }: { model: CrmModel }) {
  const {
    events,
    selectedEventId,
    setSelectedEventId,
    showEventsModal,
    setShowEventsModal,
    newEventName,
    setNewEventName,
    newEventEdition,
    setNewEventEdition,
    loadAll,
    showToast,
    showError,
  } = model;
  if (!showEventsModal) return null;
  return (
    <CrmDialog onClose={() => setShowEventsModal(false)}>
      {" "}
      <div className="flex items-center justify-between">
        <DialogTitle className="pr-8">Edições de Eventos</DialogTitle>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newEventName.trim() || !newEventEdition.trim()) return;
          const created = await crmApi.createEvent({
            eventName: newEventName.trim(),
            edition: newEventEdition.trim(),
          });
          setNewEventName("");
          setNewEventEdition("");
          setSelectedEventId(created.id);
          showToast(`Edição "${created.label}" cadastrada.`);
          await loadAll(created.id);
        }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        <Input
          type="text"
          value={newEventName}
          onChange={(e) => setNewEventName(e.target.value)}
          placeholder="Evento (ex: DevFest)"
          required
          className="sm:col-span-2 px-3 py-2 rounded-xl bg-background border border-border text-xs"
        />
        <Input
          type="text"
          value={newEventEdition}
          onChange={(e) => setNewEventEdition(e.target.value)}
          placeholder="Edição (ex: 2026)"
          required
          className="px-3 py-2 rounded-xl bg-background border border-border text-xs"
        />
        <Button
          size="sm"
          type="submit"
          className="sm:col-span-3 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
        >
          + Cadastrar edição
        </Button>
      </form>
      <div className="space-y-2 max-h-60 overflow-y-auto">
        {events.length === 0 ? (
          <EmptyState title="Nenhuma edição cadastrada ainda. Cadastre acima para vincular relacionamentos e patrocínios." />
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="p-2.5 rounded-xl bg-background border border-border flex items-center justify-between text-xs"
            >
              <span className="font-semibold text-foreground">{ev.label}</span>
              <ConfirmAction
                name={ev.label}
                title="Remover edição"
                onConfirm={async () => {
                  try {
                    await crmApi.deleteEvent(ev.id);
                    if (selectedEventId === ev.id) {
                      setSelectedEventId("");
                    }
                    showToast(`Edição "${ev.label}" removida.`);
                    await loadAll(
                      selectedEventId === ev.id
                        ? undefined
                        : selectedEventId || undefined,
                    );
                  } catch (err) {
                    showError(
                      err instanceof Error
                        ? err.message
                        : "Não foi possível remover.",
                    );
                  }
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </ConfirmAction>
            </div>
          ))
        )}
      </div>
    </CrmDialog>
  );
}
