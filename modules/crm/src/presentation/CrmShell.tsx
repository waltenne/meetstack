import {
  LayoutDashboard,
  Users,
  Building2,
  Handshake,
  DollarSign,
  CheckSquare,
  BarChart3,
  CalendarPlus,
} from "lucide-react";
import { Button, Select, Toast, LoadingState, ErrorState } from "@meetstack/ui";
import { ChoiceButton } from "./CrmActions.js";
import { useCrm, type CrmTab } from "./useCrm.js";
import { Overview } from "./Overview.js";
import { Contacts } from "./Contacts.js";
import { Organizations } from "./Organizations.js";
import { Relationships } from "./Relationships.js";
import { Sponsorships } from "./Sponsorships.js";
import { Activities } from "./Activities.js";
import { Reports } from "./Reports.js";
import { ContactDetails } from "./ContactDetails.js";
import { OrganizationDetails } from "./OrganizationDetails.js";
import { CsvImport } from "./CsvImport.js";
import { LostOpportunity } from "./LostOpportunity.js";
import { CompleteActivity } from "./CompleteActivity.js";
import { EventEditions } from "./EventEditions.js";
const tabs: Array<{ id: CrmTab; label: string; icon: typeof Users }> = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "contacts", label: "Contatos", icon: Users },
  { id: "organizations", label: "Organizações", icon: Building2 },
  { id: "relationships", label: "Relacionamentos", icon: Handshake },
  { id: "sponsorships", label: "Patrocínios", icon: DollarSign },
  { id: "activities", label: "Atividades", icon: CheckSquare },
  { id: "reports", label: "Relatórios", icon: BarChart3 },
];

export function CrmShell() {
  const model = useCrm();
  const {
    tab,
    setTab,
    events,
    selectedEventId,
    setSelectedEventId,
    notice,
    setShowEventsModal,
    loadAll,
    loading,
    loadError,
  } = model;
  return (
    <div className="w-full px-4 py-4 sm:px-6 sm:py-6 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            CRM de Eventos
          </h1>
          <p className="text-sm text-muted-foreground">
            Patrocinadores, palestrantes, parceiros e próximos passos por
            edição.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filtrar por edição do evento"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            wrapperClassName="w-auto"
            className="h-auto w-auto py-2 rounded-xl bg-card border-border text-sm text-foreground"
          >
            <option value="">Todas as edições</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.label}
              </option>
            ))}
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowEventsModal(true)}
            className="h-auto px-3 py-2 rounded-xl bg-card border-border text-xs font-semibold gap-1.5 hover:border-primary/40"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-primary" />
            <span>Edições ({events.length})</span>
          </Button>
        </div>
      </div>

      {notice && <Toast {...notice} />}
      {loading && <LoadingState variant="inline" label="Carregando CRM…" />}
      {loadError && (
        <ErrorState
          title="Não foi possível carregar o CRM."
          action={
            <Button onClick={() => void loadAll(selectedEventId || undefined)}>
              Tentar novamente
            </Button>
          }
        />
      )}
      {/* Internal Navigation Tabs */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <ChoiceButton
              key={t.id}
              onClick={() => setTab(t.id)}
              active={active}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </ChoiceButton>
          );
        })}
      </nav>

      {tab === "overview" && <Overview model={model} />}
      {tab === "contacts" && <Contacts model={model} />}
      {tab === "organizations" && <Organizations model={model} />}
      {tab === "relationships" && <Relationships model={model} />}
      {tab === "sponsorships" && <Sponsorships model={model} />}
      {tab === "activities" && <Activities model={model} />}
      {tab === "reports" && <Reports model={model} />}
      <ContactDetails model={model} />
      <OrganizationDetails model={model} />
      <CsvImport model={model} />
      <LostOpportunity model={model} />
      <CompleteActivity model={model} />
      <EventEditions model={model} />
    </div>
  );
}
