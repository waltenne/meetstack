import { CalendarClock } from "lucide-react";
import { Button, Input, Select, EmptyState } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { ChoiceButton, ActivityBadge } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function Activities({ model }: { model: CrmModel }) {
  const {
    selectedEventId,
    contacts,
    actMode,
    setActMode,
    actSubject,
    setActSubject,
    actDueDate,
    setActDueDate,
    actOwner,
    setActOwner,
    actContactId,
    setActContactId,
    actFilter,
    setActFilter,
    setCompleteModal,
    rescheduleId,
    setRescheduleId,
    rescheduleDate,
    setRescheduleDate,
    loadAll,
    showToast,
    handleCreateActivity,
    todayIso,
    filteredActivities,
  } = model;
  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateActivity}
        className="p-4 rounded-2xl bg-card border border-border space-y-3"
      >
        <div className="flex items-center gap-2 text-xs">
          <ChoiceButton
            onClick={() => setActMode("schedule")}
            active={actMode === "schedule"}
          >
            Agendar atividade
          </ChoiceButton>
          <ChoiceButton
            onClick={() => setActMode("log")}
            active={actMode === "log"}
          >
            Registrar interação realizada
          </ChoiceButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-muted-foreground">
              Assunto *
            </label>
            <Input
              type="text"
              value={actSubject}
              onChange={(e) => setActSubject(e.target.value)}
              placeholder="Ex: Retornar proposta"
              required
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-muted-foreground">
              Responsável *
            </label>
            <Input
              type="text"
              value={actOwner}
              onChange={(e) => setActOwner(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-muted-foreground">
              Prazo
            </label>
            <Input
              type="date"
              value={actDueDate}
              onChange={(e) => setActDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-mono text-muted-foreground">
              Contato vinculado
            </label>
            <Select
              value={actContactId}
              onChange={(e) => setActContactId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
            >
              <option value="">Nenhum</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <Button
          size="sm"
          type="submit"
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
        >
          {actMode === "schedule" ? "Agendar atividade" : "Registrar interação"}
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            { id: "all", label: "Todas" },
            { id: "mine", label: "Minhas atividades" },
            { id: "overdue", label: "Vencidas" },
            { id: "today", label: "Hoje" },
            { id: "upcoming", label: "Próximas" },
            { id: "pending", label: "Pendentes" },
            { id: "completed", label: "Concluídas" },
          ] as const
        ).map((f) => (
          <ChoiceButton
            key={f.id}
            onClick={() => setActFilter(f.id)}
            active={actFilter === f.id}
          >
            {f.label}
          </ChoiceButton>
        ))}
      </div>

      <div className="space-y-2">
        {filteredActivities.length === 0 ? (
          <EmptyState title="Nenhuma atividade neste filtro." />
        ) : (
          filteredActivities.map((a) => (
            <div
              key={a.id}
              className="p-3.5 rounded-xl bg-card border border-border flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <div>
                <div className="font-semibold text-foreground">{a.subject}</div>
                <div className="text-xs text-muted-foreground">
                  Resp.: {a.owner}
                  {a.dueDate ? ` · Prazo: ${a.dueDate}` : ""}
                  {a.outcome ? ` · Resultado: ${a.outcome}` : ""}
                </div>
              </div>
              {a.status === "pending" ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {rescheduleId === a.id ? (
                    <>
                      <Input
                        type="date"
                        value={rescheduleDate}
                        onChange={(e) => setRescheduleDate(e.target.value)}
                        className="px-2 py-1 rounded bg-background border border-border text-xs"
                      />
                      <Button
                        size="sm"
                        type="button"
                        onClick={async () => {
                          await crmApi.updateActivity(a.id, {
                            dueDate: rescheduleDate,
                          });
                          setRescheduleId(null);
                          showToast("Atividade reagendada.");
                          await loadAll(selectedEventId || undefined);
                        }}
                        className="px-2.5 py-1 rounded bg-primary text-primary-foreground text-xs font-semibold"
                      >
                        Salvar
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={() => {
                        setRescheduleId(a.id);
                        setRescheduleDate(a.dueDate || todayIso);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-background border border-border text-xs flex items-center gap-1"
                    >
                      <CalendarClock className="w-3 h-3" />
                      <span>Reagendar</span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={() =>
                      setCompleteModal({
                        act: a,
                        outcome: "Concluída",
                        nextSubject: "",
                        nextDueDate: "",
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold"
                  >
                    Concluir
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={async () => {
                      await crmApi.updateActivity(a.id, {
                        status: "canceled",
                      });
                      showToast("Atividade cancelada.");
                      await loadAll(selectedEventId || undefined);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-background border border-border text-xs text-muted-foreground"
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <ActivityBadge status={a.status} />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
