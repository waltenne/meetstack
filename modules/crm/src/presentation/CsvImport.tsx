import { Button, Textarea, DialogTitle } from "@meetstack/ui";
import { crmApi } from "./client.js";
import { CrmDialog } from "./CrmActions.js";
import { type CrmModel } from "./useCrm.js";
export function CsvImport({ model }: { model: CrmModel }) {
  const {
    selectedEventId,
    showCsvModal,
    setShowCsvModal,
    csvText,
    setCsvText,
    csvPreview,
    setCsvPreview,
    loadAll,
    showToast,
  } = model;
  if (!showCsvModal) return null;
  return (
    <CrmDialog wide onClose={() => setShowCsvModal(false)}>
      {" "}
      <div className="flex items-center justify-between">
        <DialogTitle className="pr-8">Importar Contatos via CSV</DialogTitle>
      </div>
      <p className="text-xs text-muted-foreground">
        Colunas aceitas: <code>nome,email,telefone,cargo,organizacao</code>
      </p>
      <Textarea
        rows={5}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        placeholder={
          "nome,email,telefone,cargo,organizacao\nJoão Souza,joao@acme.com,(62) 98888-0000,Diretor,Acme Cloud"
        }
        className="w-full px-3 py-2 rounded-xl bg-background border border-border text-xs font-mono"
      />
      {csvPreview && (
        <div className="p-3 rounded-xl bg-background border border-border text-xs space-y-1">
          <div>Total de linhas: {csvPreview.totalRows}</div>
          <div className="text-emerald-400">
            Novos contatos válidos: {csvPreview.newRows.length}
          </div>
          <div className="text-amber-400">
            Duplicados ignorados: {csvPreview.duplicates.length}
          </div>
          {csvPreview.errors.length > 0 && (
            <div className="text-red-400">
              Erros: {csvPreview.errors.length}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          type="button"
          onClick={async () => {
            if (!csvText.trim()) return;
            const res = await crmApi.importContactsCsv(csvText, true);
            setCsvPreview(res);
          }}
          className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-semibold"
        >
          Pré-visualizar
        </Button>
        <Button
          size="sm"
          type="button"
          disabled={!csvPreview || csvPreview.newRows.length === 0}
          onClick={async () => {
            const res = await crmApi.importContactsCsv(csvText, false);
            setShowCsvModal(false);
            setCsvText("");
            setCsvPreview(null);
            showToast(`${res.createdCount} contatos importados.`);
            await loadAll(selectedEventId || undefined);
          }}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
        >
          Confirmar importação
        </Button>
      </div>
    </CrmDialog>
  );
}
