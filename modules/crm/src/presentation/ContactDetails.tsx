import { Archive, Pencil } from "lucide-react";
import { Button, Input, Select, DialogTitle } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { ROLE_LABELS } from "./crmDisplay.js";
import {
  ActivityBadge,
  CrmDialog,
  DialogActions,
  ConfirmAction,
} from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function ContactDetails({ model }: { model: CrmModel }) {
  const {
    setTab,
    selectedEventId,
    orgs,
    relationships,
    activities,
    selectedContact,
    setSelectedContact,
    editingContact,
    setEditingContact,
    editContactForm,
    setEditContactForm,
    setActMode,
    setActContactId,
    setActOrgId,
    loadAll,
    showToast,
    showError,
  } = model;
  if (!selectedContact) return null;
  return (
    <CrmDialog drawer onClose={() => setSelectedContact(null)}>
      {" "}
      <div className="flex items-center justify-between pr-8 pb-3 border-b border-border">
        <DialogTitle className="pr-8">{selectedContact.name}</DialogTitle>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            type="button"
            title="Editar contato"
            onClick={() => {
              setEditContactForm({
                name: selectedContact.name,
                email: selectedContact.email || "",
                phone: selectedContact.phone || "",
                roleTitle: selectedContact.roleTitle || "",
                organizationId: selectedContact.organizationId || "",
                notes: selectedContact.notes || "",
              });
              setEditingContact((v) => !v);
            }}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
          >
            <Pencil className="w-4 h-4" />
          </Button>
          <ConfirmAction
            name={selectedContact.name}
            title="Arquivar contato"
            onConfirm={async () => {
              try {
                await crmApi.archiveContact(selectedContact.id);
              } catch {
                showError("Não foi possível arquivar.");
                return;
              }
              setSelectedContact(null);
              showToast("Contato arquivado.");
              await loadAll(selectedEventId || undefined);
            }}
          >
            <Archive className="w-4 h-4" />
          </ConfirmAction>
        </div>
      </div>
      {editingContact ? (
        <div className="space-y-2.5 text-xs">
          <Input
            type="text"
            value={editContactForm.name}
            onChange={(e) =>
              setEditContactForm((p) => ({ ...p, name: e.target.value }))
            }
            placeholder="Nome"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Input
            type="email"
            value={editContactForm.email}
            onChange={(e) =>
              setEditContactForm((p) => ({ ...p, email: e.target.value }))
            }
            placeholder="E-mail"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Input
            type="tel"
            value={editContactForm.phone}
            onChange={(e) =>
              setEditContactForm((p) => ({ ...p, phone: e.target.value }))
            }
            placeholder="Telefone"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Input
            type="text"
            value={editContactForm.roleTitle}
            onChange={(e) =>
              setEditContactForm((p) => ({
                ...p,
                roleTitle: e.target.value,
              }))
            }
            placeholder="Cargo"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          />
          <Select
            value={editContactForm.organizationId}
            onChange={(e) =>
              setEditContactForm((p) => ({
                ...p,
                organizationId: e.target.value,
              }))
            }
            className="w-full px-3 py-2 rounded-lg bg-background border border-border"
          >
            <option value="">Sem organização</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
          <DialogActions
            onConfirm={async () => {
              const updated = await crmApi.updateContact(
                selectedContact.id,
                editContactForm,
              );
              setSelectedContact(updated);
              setEditingContact(false);
              showToast("Contato atualizado.");
              await loadAll(selectedEventId || undefined);
            }}
            label="Salvar alterações"
            onCancel={() => setEditingContact(false)}
          />
        </div>
      ) : (
        <div className="text-xs text-muted-foreground space-y-1">
          {selectedContact.roleTitle && (
            <div>Cargo: {selectedContact.roleTitle}</div>
          )}
          {selectedContact.email && <div>E-mail: {selectedContact.email}</div>}
          {selectedContact.phone && (
            <div>Telefone: {selectedContact.phone}</div>
          )}
          {selectedContact.organizationId && (
            <div>
              Organização:{" "}
              {orgs.find((o) => o.id === selectedContact.organizationId)
                ?.name || "—"}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={() => {
            setActContactId(selectedContact.id);
            setActOrgId(selectedContact.organizationId || "");
            setActMode("schedule");
            setSelectedContact(null);
            setTab("activities");
          }}
          className="px-3 py-1.5 rounded-lg bg-primary/15 text-primary border border-primary/30 text-xs font-semibold"
        >
          Agendar retorno
        </Button>
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={() => {
            setActContactId(selectedContact.id);
            setActOrgId(selectedContact.organizationId || "");
            setActMode("log");
            setSelectedContact(null);
            setTab("activities");
          }}
          className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-semibold"
        >
          Registrar conversa
        </Button>
      </div>
      <div className="space-y-2">
        <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
          Relacionamentos por edição
        </div>
        {relationships
          .filter((r) => r.contactId === selectedContact.id)
          .map((r) => (
            <div
              key={r.id}
              className="p-3 rounded-xl bg-background border border-border text-xs"
            >
              {ROLE_LABELS[r.role]} · {r.nextStep || r.stage}
            </div>
          ))}
      </div>
      <div className="space-y-2">
        <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
          Linha do tempo de atividades
        </div>
        {activities
          .filter((a) => a.contactId === selectedContact.id)
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((a) => (
            <div
              key={a.id}
              className="p-2.5 rounded-xl bg-background border border-border text-xs"
            >
              <div className="font-semibold text-foreground">{a.subject}</div>
              <div className="text-muted-foreground">
                <ActivityBadge status={a.status} /> · {a.owner}
                {a.dueDate ? ` · ${a.dueDate}` : ""}
              </div>
            </div>
          ))}
      </div>
    </CrmDialog>
  );
}
