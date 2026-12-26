import { CreateButton } from "./CrmActions.js";

import { Button, Input, Select, EmptyState } from "@meetstack/ui";
import { crmApi } from "./client.js";
import type { RelationshipRole } from "../domain/crm-models.js";
import { ROLE_LABELS } from "./crmDisplay.js";
import { type CrmModel } from "./useCrm.js";
export function Relationships({ model }: { model: CrmModel }) {
  const {
    events,
    selectedEventId,
    contacts,
    relationships,
    relContactId,
    setRelContactId,
    relEventId,
    setRelEventId,
    relRole,
    setRelRole,
    relNextStep,
    setRelNextStep,
    showInlineRelContact,
    setShowInlineRelContact,
    inlineRelContactName,
    setInlineRelContactName,
    inlineRelContactEmail,
    setInlineRelContactEmail,
    loadAll,
    showToast,
    handleCreateRelationship,
  } = model;
  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateRelationship}
        className="p-4 rounded-2xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Contato *
          </label>
          <Select
            value={relContactId}
            onChange={(e) => setRelContactId(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          >
            <option value="">Selecione...</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Edição *
          </label>
          <Select
            value={relEventId || selectedEventId}
            onChange={(e) => setRelEventId(e.target.value)}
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
            Papel *
          </label>
          <Select
            value={relRole}
            onChange={(e) => setRelRole(e.target.value as RelationshipRole)}
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          >
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Próximo passo
          </label>
          <Input
            type="text"
            value={relNextStep}
            onChange={(e) => setRelNextStep(e.target.value)}
            placeholder="Ex: Confirmar palestra"
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="flex items-end">
          <CreateButton>Novo relacionamento</CreateButton>
        </div>
      </form>

      <div className="text-xs text-muted-foreground space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span>Não encontrou o contato?</span>
          <Button
            size="sm"
            variant="ghost"
            type="button"
            onClick={() => setShowInlineRelContact((v) => !v)}
            className="text-primary underline font-semibold"
          >
            {showInlineRelContact
              ? "Fechar criação rápida"
              : "Criar contato aqui e vincular"}
          </Button>
        </div>
        {showInlineRelContact && (
          <div className="p-3 rounded-xl bg-card border border-border flex flex-wrap items-end gap-2">
            <div className="space-y-1 flex-1 min-w-[160px]">
              <label className="text-[11px] font-mono text-muted-foreground">
                Nome do novo contato *
              </label>
              <Input
                type="text"
                value={inlineRelContactName}
                onChange={(e) => setInlineRelContactName(e.target.value)}
                placeholder="Ex: Ana Costa"
                className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
              />
            </div>
            <div className="space-y-1 flex-1 min-w-[160px]">
              <label className="text-[11px] font-mono text-muted-foreground">
                E-mail
              </label>
              <Input
                type="email"
                value={inlineRelContactEmail}
                onChange={(e) => setInlineRelContactEmail(e.target.value)}
                placeholder="ana@empresa.com"
                className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
              />
            </div>
            <Button
              size="sm"
              type="button"
              onClick={async () => {
                if (!inlineRelContactName.trim()) return;
                const created = await crmApi.createContact({
                  name: inlineRelContactName.trim(),
                  email: inlineRelContactEmail.trim() || undefined,
                });
                setInlineRelContactName("");
                setInlineRelContactEmail("");
                setShowInlineRelContact(false);
                await loadAll(selectedEventId || undefined);
                setRelContactId(created.id);
                showToast(`Contato "${created.name}" criado e selecionado.`);
              }}
              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              Salvar e selecionar
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        {relationships.length === 0 ? (
          <EmptyState
            title={
              selectedEventId
                ? "Nenhum relacionamento cadastrado para esta edição."
                : "Nenhum relacionamento cadastrado em todas as edições."
            }
          />
        ) : (
          relationships.map((r) => {
            const cnt = contacts.find((c) => c.id === r.contactId);
            const ev = events.find((e) => e.id === r.eventEditionId);
            return (
              <div
                key={r.id}
                className="p-3.5 rounded-xl bg-card border border-border text-sm flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-foreground">
                    {cnt?.name || r.contactId}
                  </span>{" "}
                  <span className="text-xs text-primary font-mono">
                    · {ROLE_LABELS[r.role]}
                  </span>
                  <div className="text-xs text-muted-foreground">
                    {ev?.label} · {r.nextStep || r.stage}
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">
                  Resp.: {r.owner}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
