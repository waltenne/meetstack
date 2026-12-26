import { AlertCircle } from "lucide-react";
import { Button, cn } from "@meetstack/ui";
import { type CrmModel } from "./useCrm.js";
export function Overview({ model }: { model: CrmModel }) {
  const { setTab, reports, setSpView, setSpStageFilter, setActFilter } = model;
  if (!reports) return null;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricButton
          label="Oportunidades totais"
          value={reports.totalOpportunities}
          onClick={() => {
            setSpStageFilter("all");
            setTab("sponsorships");
          }}
        />

        <MetricButton
          label="Em aberto"
          value={reports.openOpportunities}
          onClick={() => {
            setSpStageFilter("open");
            setTab("sponsorships");
          }}
        />

        <MetricButton
          label="Confirmadas"
          value={reports.confirmedOpportunities}
          onClick={() => {
            setSpStageFilter("confirmed");
            setTab("sponsorships");
          }}
          confirmed
        />

        <MetricButton
          label="Atividades pendentes"
          value={reports.pendingActivities}
          onClick={() => {
            setActFilter("pending");
            setTab("activities");
          }}
        />
      </div>

      <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-foreground">
          <AlertCircle className="w-4 h-4 text-amber-400" />
          <span>Precisa da sua atenção</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <MetricButton
            label="Retornos pendentes"
            value={reports.pendingActivities}
            onClick={() => {
              setActFilter("pending");
              setTab("activities");
            }}
            compact
          />
          <MetricButton
            label="Oportunidades sem próximo passo"
            value={reports.opportunitiesWithoutNextAction}
            onClick={() => {
              setSpStageFilter("open");
              setTab("sponsorships");
            }}
            compact
          />
          <MetricButton
            label="Contrapartidas pendentes"
            value={reports.pendingDeliverables}
            onClick={() => {
              setSpView("deliverables");
              setTab("sponsorships");
            }}
            compact
          />
        </div>
      </div>
    </div>
  );
}

function MetricButton({
  label,
  value,
  onClick,
  compact = false,
  confirmed = false,
}: {
  label: string;
  value: number;
  onClick: () => void;
  compact?: boolean;
  confirmed?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className={cn(
        "block h-auto text-left border border-border hover:border-primary/40",
        compact
          ? "p-3 rounded-xl bg-background"
          : "p-4 rounded-2xl bg-card space-y-1",
      )}
    >
      <span
        className={cn("block text-muted-foreground", !compact && "font-mono")}
      >
        {label}
      </span>
      <span
        className={cn(
          "block font-bold",
          compact ? "text-lg" : "text-2xl",
          confirmed ? "text-emerald-400" : "text-foreground",
        )}
      >
        {value}
      </span>
    </Button>
  );
}
