import { CreateButton } from "./CrmActions.js";
import { AlertCircle, Upload, Download } from "lucide-react";
import { Button, Input, Select, EmptyState } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { type CrmModel } from "./useCrm.js";
export function Contacts({ model }: { model: CrmModel }) {
  const {
    contacts,
    orgs,
    searchQuery,
    setSearchQuery,
    setSelectedContact,
    setEditingContact,
    newContactName,
    setNewContactName,
    newContactEmail,
    setNewContactEmail,
    newContactPhone,
    setNewContactPhone,
    newContactOrgId,
    setNewContactOrgId,
    duplicateWarning,
    setDuplicateWarning,
    setShowCsvModal,
    setCsvPreview,
    saveNewContact,
    handleCreateContact,
  } = model;
  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateContact}
        className="p-4 rounded-2xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Nome *
          </label>
          <Input
            type="text"
            value={newContactName}
            onChange={(e) => setNewContactName(e.target.value)}
            placeholder="Ex: Maria Silva"
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            E-mail
          </label>
          <Input
            type="email"
            value={newContactEmail}
            onChange={(e) => setNewContactEmail(e.target.value)}
            placeholder="maria@empresa.com"
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Telefone
          </label>
          <Input
            type="tel"
            value={newContactPhone}
            onChange={(e) => setNewContactPhone(e.target.value)}
            placeholder="(62) 99999-9999"
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Organização
          </label>
          <Select
            value={newContactOrgId}
            onChange={(e) => setNewContactOrgId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          >
            <option value="">Sem organização</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end">
          <CreateButton>Novo contato</CreateButton>
        </div>
      </form>

      {duplicateWarning.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-2">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Possível contato duplicado encontrado ({duplicateWarning[0]!.name}
              {duplicateWarning[0]!.email
                ? ` · ${duplicateWarning[0]!.email}`
                : ""}
              )
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => {
                setSelectedContact(duplicateWarning[0]!);
                setEditingContact(false);
                setDuplicateWarning([]);
              }}
              className="px-3 py-1.5 rounded-lg bg-background border border-border text-foreground font-semibold"
            >
              Abrir contato existente
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => void saveNewContact()}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold"
            >
              Salvar mesmo assim
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => setDuplicateWarning([])}
              className="px-3 py-1.5 rounded-lg bg-transparent text-muted-foreground"
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por nome, organização, e-mail ou telefone..."
          className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl bg-card border border-border text-sm"
        />
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={() => {
            setCsvPreview(null);
            setShowCsvModal(true);
          }}
          className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-semibold flex items-center gap-1.5 hover:border-primary/40"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Importar CSV</span>
        </Button>
        <a
          href={crmApi.getExportContactsCsvUrl(searchQuery)}
          download="crm-contatos.csv"
          className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-semibold flex items-center gap-1.5 hover:border-primary/40"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar CSV</span>
        </a>
      </div>

      <div className="space-y-2">
        {contacts.length === 0 ? (
          <EmptyState
            title={
              searchQuery
                ? "Nenhum contato encontrado para esta busca."
                : "Nenhum contato cadastrado ainda."
            }
          />
        ) : (
          contacts.map((c) => {
            const org = orgs.find((o) => o.id === c.organizationId);
            return (
              <Button
                size="sm"
                variant="ghost"
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedContact(c);
                  setEditingContact(false);
                }}
                className="w-full h-auto text-left p-3.5 rounded-xl bg-card hover:border-primary/40 border border-border flex items-center justify-between text-sm transition-colors"
              >
                <div>
                  <div className="font-semibold text-foreground">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {[org?.name, c.email, c.phone]
                      .filter(Boolean)
                      .join(" · ") || "Sem detalhes"}
                  </div>
                </div>
                <span className="text-xs font-mono text-primary">
                  Ver ficha →
                </span>
              </Button>
            );
          })
        )}
      </div>
    </div>
  );
}
