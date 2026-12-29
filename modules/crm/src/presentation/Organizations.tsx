import { CreateButton } from "./CrmActions.js";

import { Button, Input } from "@meetstack/ui";
import { type CrmModel } from "./useCrm.js";
export function Organizations({ model }: { model: CrmModel }) {
  const {
    contacts,
    orgs,
    sponsorships,
    setSelectedOrg,
    setEditingOrg,
    newOrgName,
    setNewOrgName,
    newOrgWebsite,
    setNewOrgWebsite,
    handleCreateOrg,
  } = model;
  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateOrg}
        className="p-4 rounded-2xl bg-card border border-border grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Nome da organização *
          </label>
          <Input
            type="text"
            value={newOrgName}
            onChange={(e) => setNewOrgName(e.target.value)}
            placeholder="Ex: Acme Cloud"
            required
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-mono text-muted-foreground">
            Site (opcional)
          </label>
          <Input
            type="text"
            value={newOrgWebsite}
            onChange={(e) => setNewOrgWebsite(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
          />
        </div>
        <div className="flex items-end">
          <CreateButton>Nova organização</CreateButton>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {orgs.map((o) => {
          const linkedCnt = contacts.filter(
            (c) => c.organizationId === o.id,
          ).length;
          const linkedSp = sponsorships.filter(
            (s) => s.organizationId === o.id,
          ).length;
          return (
            <Button
              size="sm"
              variant="ghost"
              key={o.id}
              type="button"
              onClick={() => {
                setSelectedOrg(o);
                setEditingOrg(false);
              }}
              className="p-4 rounded-xl bg-card hover:border-primary/40 border border-border h-auto text-left flex items-center justify-between transition-colors"
            >
              <div>
                <div className="text-sm font-bold text-foreground">
                  {o.name}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {linkedCnt} contatos · {linkedSp} patrocínios
                </div>
              </div>
              <span className="text-xs font-mono text-primary">
                Abrir ficha →
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
