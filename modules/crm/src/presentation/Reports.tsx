import { formatCurrency } from "./crmDisplay.js";
import { type CrmModel } from "./useCrm.js";
export function Reports({ model }: { model: CrmModel }) {
  const { reports } = model;
  if (!reports) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="p-5 rounded-2xl bg-card border border-border space-y-2 text-sm">
        <h2 className="font-bold text-foreground">Resumo do Funil</h2>
        <div>Oportunidades totais: {reports.totalOpportunities}</div>
        <div>Em aberto: {reports.openOpportunities}</div>
        <div>Confirmadas: {reports.confirmedOpportunities}</div>
        <div>Encerradas sem acordo: {reports.lostOpportunities}</div>
        <div>Contrapartidas pendentes: {reports.pendingDeliverables}</div>
      </div>
      <div className="p-5 rounded-2xl bg-card border border-border space-y-2 text-sm">
        <h2 className="font-bold text-foreground">Valores por Moeda</h2>
        {Object.entries(reports.totalsByCurrency || {}).map(([curr, vals]) => (
          <div key={curr} className="space-y-1">
            <div className="font-mono font-bold text-primary">{curr}</div>
            <div>Em negociação: {formatCurrency(vals.proposedOpen, curr)}</div>
            <div>Confirmado: {formatCurrency(vals.confirmed, curr)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
