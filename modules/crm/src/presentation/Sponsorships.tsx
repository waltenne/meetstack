import { changeStage } from "./changeStage.js";
import { Kanban, List } from "lucide-react";
import { Button, Input, Select, StatusBadge, EmptyState } from "@meetstack/ui";
import { crmApi } from "./client.js";
import type { CrmSponsorship, SponsorshipStage } from "../domain/crm-models.js";
import { STAGE_LABELS, formatCurrency } from "./crmDisplay.js";
import { ChoiceButton } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function Sponsorships({ model }: { model: CrmModel }) {
  const {
    events,
    selectedEventId,
    orgs,
    pendingDeliverables,
    spView,
    setSpView,
    spStageFilter,
    setSpStageFilter,
    newSpOrgId,
    setNewSpOrgId,
    newSpEventId,
    setNewSpEventId,
    newSpAmount,
    setNewSpAmount,
    newSpCurrency,
    newSpNextAction,
    setNewSpNextAction,
    deliverableInput,
    setDeliverableInput,
    loadAll,
    showToast,
    handleCreateSponsorship,
    filteredSponsorships,
  } = model;
  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateSponsorship}
        className="p-4 rounded-2xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Organização *
          </label>
          <Select
            value={newSpOrgId}
            onChange={(e) => setNewSpOrgId(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          >
            <option value="">Selecione...</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Edição *
          </label>
          <Select
            value={newSpEventId || selectedEventId}
            onChange={(e) => setNewSpEventId(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Valor Proposto ({newSpCurrency})
          </label>
          <Input
            type="number"
            min={0}
            value={newSpAmount}
            onChange={(e) => setNewSpAmount(e.target.value)}
            placeholder="Ex: 5000"
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Próximo passo
          </label>
          <Input
            type="text"
            value={newSpNextAction}
            onChange={(e) => setNewSpNextAction(e.target.value)}
            placeholder="Ex: Enviar mídia kit"
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="flex items-end">
          <Button
            size="sm"
            type="submit"
            className="w-full px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
          >
            Novo patrocínio
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "Todas" },
              { id: "open", label: "Em aberto" },
              { id: "confirmed", label: "Confirmadas" },
              { id: "closed_lost", label: "Encerradas sem acordo" },
            ] as const
          ).map((f) => (
            <ChoiceButton
              key={f.id}
              onClick={() => {
                setSpStageFilter(f.id);
                if (spView === "deliverables") setSpView("list");
              }}
              active={spStageFilter === f.id && spView !== "deliverables"}
            >
              {f.label}
            </ChoiceButton>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <ChoiceButton
            onClick={() => setSpView("list")}
            active={spView === "list"}
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista</span>
          </ChoiceButton>
          <ChoiceButton
            onClick={() => setSpView("kanban")}
            active={spView === "kanban"}
            className="hidden md:flex"
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Funil</span>
          </ChoiceButton>
          <ChoiceButton
            onClick={() => setSpView("deliverables")}
            active={spView === "deliverables"}
          >
            Contrapartidas a cumprir ({pendingDeliverables.length})
          </ChoiceButton>
        </div>
      </div>

      {spView === "deliverables" && (
        <div className="space-y-2">
          {pendingDeliverables.length === 0 ? (
            <EmptyState title="Nenhuma contrapartida pendente no momento." />
          ) : (
            pendingDeliverables.map((item) => {
              const ev = events.find((e) => e.id === item.eventEditionId);
              return (
                <div
                  key={item.deliverable.id}
                  className="p-3.5 rounded-xl bg-card border border-border flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={false}
                      onChange={async () => {
                        await crmApi.toggleDeliverable(
                          item.sponsorshipId,
                          item.deliverable.id,
                          "completed",
                        );
                        showToast("Contrapartida marcada como concluída.");
                        await loadAll(selectedEventId || undefined);
                      }}
                    />
                    <div>
                      <div className="font-semibold text-foreground">
                        {item.deliverable.description}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.organizationName} · {ev?.label} · Resp.:{" "}
                        {item.deliverable.owner}
                        {item.deliverable.dueDate
                          ? ` · Prazo: ${item.deliverable.dueDate}`
                          : ""}
                      </div>
                    </div>
                  </label>
                  <StatusBadge
                    status="degraded"
                    label="Pendente"
                    showDot={false}
                  />
                </div>
              );
            })
          )}
        </div>
      )}

      {spView === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto">
          {(Object.keys(STAGE_LABELS) as SponsorshipStage[]).map((stage) => {
            const colItems = filteredSponsorships.filter(
              (s) => s.stage === stage,
            );
            return (
              <div
                key={stage}
                className="p-3 rounded-xl bg-card border border-border space-y-2.5 min-w-[200px]"
              >
                <div className="flex items-center justify-between text-xs font-bold text-foreground pb-1 border-b border-border/60">
                  <span>{STAGE_LABELS[stage]}</span>
                  <span className="font-mono text-muted-foreground">
                    {colItems.length}
                  </span>
                </div>
                {colItems.map((sp) => {
                  const org = orgs.find((o) => o.id === sp.organizationId);
                  return (
                    <div
                      key={sp.id}
                      className="p-2.5 rounded-lg bg-background border border-border space-y-1.5 text-xs"
                    >
                      <div className="font-semibold text-foreground">
                        {org?.name || sp.organizationId}
                      </div>
                      <div className="text-muted-foreground">
                        {formatCurrency(
                          sp.stage === "confirmed"
                            ? sp.confirmedAmount
                            : sp.proposedAmount,
                          sp.currency,
                        )}
                      </div>
                      {sp.nextAction && (
                        <div className="text-[11px] text-primary">
                          Próx.: {sp.nextAction}
                        </div>
                      )}
                      <StageSelect sp={sp} model={model} compact />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {spView === "list" && (
        <div className="space-y-3">
          {filteredSponsorships.map((sp) => {
            const org = orgs.find((o) => o.id === sp.organizationId);
            const ev = events.find((e) => e.id === sp.eventEditionId);
            return (
              <div
                key={sp.id}
                className="p-4 rounded-xl bg-card border border-border space-y-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-foreground">
                      {org?.name || sp.organizationId}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {ev?.label}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Proposto: {formatCurrency(sp.proposedAmount, sp.currency)}
                      {sp.stage === "confirmed" &&
                        ` · Confirmado: ${formatCurrency(sp.confirmedAmount, sp.currency)}`}
                      {sp.lostReason && ` · Motivo: ${sp.lostReason}`}
                      {sp.nextAction && ` · Próx.: ${sp.nextAction}`}
                    </div>
                  </div>
                  <StageSelect sp={sp} model={model} />
                </div>

                {sp.stage === "confirmed" && (
                  <div className="pt-2 border-t border-border/60 space-y-2">
                    <div className="text-[11px] font-mono uppercase text-muted-foreground font-semibold">
                      Contrapartidas ({sp.deliverables.length})
                    </div>
                    {sp.deliverables.map((d) => (
                      <label
                        key={d.id}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={d.status === "completed"}
                          onChange={async () => {
                            await crmApi.toggleDeliverable(
                              sp.id,
                              d.id,
                              d.status === "completed"
                                ? "pending"
                                : "completed",
                            );
                            await loadAll(selectedEventId || undefined);
                          }}
                        />
                        <span
                          className={
                            d.status === "completed"
                              ? "line-through text-muted-foreground"
                              : "text-foreground"
                          }
                        >
                          {d.description}
                        </span>
                      </label>
                    ))}
                    <div className="flex gap-2">
                      <Input
                        type="text"
                        value={deliverableInput[sp.id] || ""}
                        onChange={(e) =>
                          setDeliverableInput((prev) => ({
                            ...prev,
                            [sp.id]: e.target.value,
                          }))
                        }
                        placeholder="Nova contrapartida (ex: Enviar logo)..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs"
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        onClick={async () => {
                          const desc = (deliverableInput[sp.id] || "").trim();
                          if (!desc) return;
                          await crmApi.addDeliverable(sp.id, {
                            description: desc,
                            owner: sp.owner,
                          });
                          setDeliverableInput((prev) => ({
                            ...prev,
                            [sp.id]: "",
                          }));
                          await loadAll(selectedEventId || undefined);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-muted text-xs font-semibold"
                      >
                        Adicionar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
function StageSelect({
  sp,
  model,
  compact = false,
}: {
  sp: CrmSponsorship;
  model: CrmModel;
  compact?: boolean;
}) {
  return (
    <Select
      aria-label={compact ? "Mover etapa" : "Etapa do patrocínio"}
      value={sp.stage}
      onChange={(e) =>
        changeStage(sp, e.target.value as SponsorshipStage, model)
      }
      className={
        compact
          ? "w-full px-2 py-1 rounded bg-card text-[11px]"
          : "px-2.5 py-1.5 rounded-lg bg-background text-xs"
      }
    >
      {Object.entries(STAGE_LABELS).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </Select>
  );
}
