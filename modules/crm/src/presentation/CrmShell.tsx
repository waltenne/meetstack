import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Building2,
  Handshake,
  DollarSign,
  CheckSquare,
  BarChart3,
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  Upload,
  Download,
  Kanban,
  List,
  Archive,
  Pencil,
  CalendarClock,
  CalendarPlus,
  Trash2,
} from "lucide-react";
import { Input, Button, Select, Textarea } from "@meetstack/ui";
import { crmApi } from "./client.js";
import type {
  ActivityType,
  CrmActivity,
  CrmContact,
  CrmEventEdition,
  CrmOrganization,
  CrmRelationship,
  CrmSponsorship,
  RelationshipRole,
  SponsorshipStage,
} from "../domain/crm-models.js";

type CrmTab =
  | "overview"
  | "contacts"
  | "organizations"
  | "relationships"
  | "sponsorships"
  | "activities"
  | "reports";

const STAGE_LABELS: Record<SponsorshipStage, string> = {
  prospecting: "Prospecção",
  contact_initiated: "Contato iniciado",
  proposal_sent: "Proposta enviada",
  negotiation: "Negociação",
  confirmed: "Confirmado",
  closed_lost: "Encerrado sem acordo",
};

const ROLE_LABELS: Record<RelationshipRole, string> = {
  sponsor: "Patrocinador",
  speaker: "Palestrante",
  partner: "Parceiro",
  participant: "Participante",
};

function formatCurrency(amount: number, currency = "BRL") {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
  }).format(amount);
}

export function CrmShell() {
  const [tab, setTab] = useState<CrmTab>("overview");
  const [events, setEvents] = useState<CrmEventEdition[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [orgs, setOrgs] = useState<CrmOrganization[]>([]);
  const [relationships, setRelationships] = useState<CrmRelationship[]>([]);
  const [sponsorships, setSponsorships] = useState<CrmSponsorship[]>([]);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [pendingDeliverables, setPendingDeliverables] = useState<
    Array<{
      sponsorshipId: string;
      organizationId: string;
      organizationName: string;
      eventEditionId: string;
      stage: SponsorshipStage;
      tier?: string;
      deliverable: {
        id: string;
        description: string;
        owner: string;
        dueDate?: string;
        status: "pending" | "in_progress" | "completed";
      };
    }>
  >([]);
  const [reports, setReports] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Detail drawers
  const [selectedContact, setSelectedContact] = useState<CrmContact | null>(
    null,
  );
  const [editingContact, setEditingContact] = useState(false);
  const [editContactForm, setEditContactForm] = useState({
    name: "",
    email: "",
    phone: "",
    roleTitle: "",
    organizationId: "",
    notes: "",
  });
  const [selectedOrg, setSelectedOrg] = useState<CrmOrganization | null>(null);
  const [editingOrg, setEditingOrg] = useState(false);
  const [editOrgForm, setEditOrgForm] = useState({
    name: "",
    website: "",
    notes: "",
  });

  // Contacts form & CSV
  const [newContactName, setNewContactName] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactRole, setNewContactRole] = useState("");
  const [newContactOrgId, setNewContactOrgId] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState<CrmContact[]>([]);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState<Awaited<
    ReturnType<typeof crmApi.importContactsCsv>
  > | null>(null);

  // Organizations form
  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgWebsite, setNewOrgWebsite] = useState("");

  // Relationships form + contextual contact creation
  const [relContactId, setRelContactId] = useState("");
  const [relEventId, setRelEventId] = useState("");
  const [relRole, setRelRole] = useState<RelationshipRole>("speaker");
  const [relOwner] = useState("Equipe");
  const [relNextStep, setRelNextStep] = useState("");
  const [showInlineRelContact, setShowInlineRelContact] = useState(false);
  const [inlineRelContactName, setInlineRelContactName] = useState("");
  const [inlineRelContactEmail, setInlineRelContactEmail] = useState("");

  // Sponsorships form & filters
  const [spView, setSpView] = useState<"list" | "kanban" | "deliverables">(
    "list",
  );
  const [spStageFilter, setSpStageFilter] = useState<string>("all");
  const [newSpOrgId, setNewSpOrgId] = useState("");
  const [newSpEventId, setNewSpEventId] = useState("");
  const [newSpAmount, setNewSpAmount] = useState("");
  const [newSpCurrency] = useState("BRL");
  const [newSpNextAction, setNewSpNextAction] = useState("");
  const [deliverableInput, setDeliverableInput] = useState<
    Record<string, string>
  >({});
  const [lostPrompt, setLostPrompt] = useState<{
    spId: string;
    reason: string;
  } | null>(null);

  // Activities form & agenda
  const [actMode, setActMode] = useState<"schedule" | "log">("schedule");
  const [actType] = useState<ActivityType>("task");
  const [actSubject, setActSubject] = useState("");
  const [actDueDate, setActDueDate] = useState("");
  const [actOwner, setActOwner] = useState("Equipe");
  const [actContactId, setActContactId] = useState("");
  const [actOrgId, setActOrgId] = useState("");
  const [actFilter, setActFilter] = useState<
    "all" | "mine" | "overdue" | "today" | "upcoming" | "completed" | "pending"
  >("all");
  const [completeModal, setCompleteModal] = useState<{
    act: CrmActivity;
    outcome: string;
    nextSubject: string;
    nextDueDate: string;
  } | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");

  // Event Editions modal
  const [showEventsModal, setShowEventsModal] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventEdition, setNewEventEdition] = useState("");

  const loadAll = async (evId?: string) => {
    try {
      const [evList, cntList, orgList, relList, spList, actList, delList, rep] =
        await Promise.all([
          crmApi.listEvents(),
          crmApi.listContacts(searchQuery),
          crmApi.listOrganizations(),
          crmApi.listRelationships(evId),
          crmApi.listSponsorships(evId),
          crmApi.listActivities(evId),
          crmApi.listPendingDeliverables(evId),
          crmApi.getReports(evId),
        ]);
      setEvents(evList);
      setContacts(cntList);
      setOrgs(orgList);
      setRelationships(relList);
      setSponsorships(spList);
      setActivities(actList);
      setPendingDeliverables(delList);
      setReports(rep);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void loadAll(selectedEventId || undefined);
  }, [selectedEventId, searchQuery]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const showError = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(null), 4500);
  };

  const saveNewContact = async () => {
    await crmApi.createContact({
      name: newContactName.trim(),
      email: newContactEmail.trim() || undefined,
      phone: newContactPhone.trim() || undefined,
      roleTitle: newContactRole.trim() || undefined,
      organizationId: newContactOrgId || undefined,
    });
    setNewContactName("");
    setNewContactEmail("");
    setNewContactPhone("");
    setNewContactRole("");
    setNewContactOrgId("");
    setDuplicateWarning([]);
    showToast("Contato salvo com sucesso.");
    await loadAll(selectedEventId || undefined);
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim()) return;
    if (duplicateWarning.length === 0) {
      const dups = await crmApi.checkDuplicateContacts({
        name: newContactName.trim(),
        email: newContactEmail.trim() || undefined,
      });
      if (dups.length > 0) {
        setDuplicateWarning(dups);
        return;
      }
    }
    await saveNewContact();
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    await crmApi.createOrganization({
      name: newOrgName.trim(),
      website: newOrgWebsite.trim() || undefined,
    });
    setNewOrgName("");
    setNewOrgWebsite("");
    showToast("Organização salva com sucesso.");
    await loadAll(selectedEventId || undefined);
  };

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEv = relEventId || selectedEventId || events[0]?.id;
    if (!relContactId || !targetEv) return;
    await crmApi.createRelationship({
      contactId: relContactId,
      eventEditionId: targetEv,
      role: relRole,
      stage: "Ativo",
      owner: relOwner.trim() || "Equipe",
      nextStep: relNextStep.trim() || undefined,
    });
    setRelContactId("");
    setRelNextStep("");
    showToast("Relacionamento vinculado ao evento.");
    await loadAll(selectedEventId || undefined);
  };

  const handleCreateSponsorship = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEv = newSpEventId || selectedEventId || events[0]?.id;
    if (!newSpOrgId || !targetEv) return;
    await crmApi.createSponsorship({
      organizationId: newSpOrgId,
      eventEditionId: targetEv,
      owner: "Equipe",
      type: "financial",
      proposedAmount: Number(newSpAmount) || 0,
      currency: newSpCurrency,
      nextAction: newSpNextAction.trim() || undefined,
    });
    setNewSpAmount("");
    setNewSpNextAction("");
    showToast("Oportunidade de patrocínio criada.");
    await loadAll(selectedEventId || undefined);
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actSubject.trim()) return;
    await crmApi.createActivity({
      type: actMode === "schedule" ? "task" : actType,
      status: actMode === "schedule" ? "pending" : "logged",
      subject: actSubject.trim(),
      owner: actOwner.trim() || "Equipe",
      dueDate: actDueDate || undefined,
      eventEditionId: selectedEventId || undefined,
      contactId: actContactId || undefined,
      organizationId: actOrgId || undefined,
    });
    setActSubject("");
    setActDueDate("");
    setActContactId("");
    setActOrgId("");
    showToast(
      actMode === "schedule"
        ? "Atividade agendada na lista Pendentes."
        : "Interação registrada no histórico.",
    );
    await loadAll(selectedEventId || undefined);
  };

  const tabs: Array<{ id: CrmTab; label: string; icon: typeof Users }> = [
    { id: "overview", label: "Visão geral", icon: LayoutDashboard },
    { id: "contacts", label: "Contatos", icon: Users },
    { id: "organizations", label: "Organizações", icon: Building2 },
    { id: "relationships", label: "Relacionamentos", icon: Handshake },
    { id: "sponsorships", label: "Patrocínios", icon: DollarSign },
    { id: "activities", label: "Atividades", icon: CheckSquare },
    { id: "reports", label: "Relatórios", icon: BarChart3 },
  ];

  const filteredSponsorships = sponsorships.filter((sp) => {
    if (spStageFilter === "open") {
      return sp.stage !== "confirmed" && sp.stage !== "closed_lost";
    }
    if (spStageFilter === "confirmed") return sp.stage === "confirmed";
    if (spStageFilter === "closed_lost") return sp.stage === "closed_lost";
    return true;
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const filteredActivities = activities.filter((a) => {
    if (actFilter === "mine")
      return a.owner === actOwner && a.status === "pending";
    if (actFilter === "overdue")
      return (
        a.status === "pending" && Boolean(a.dueDate) && a.dueDate! < todayIso
      );
    if (actFilter === "today")
      return a.status === "pending" && a.dueDate === todayIso;
    if (actFilter === "upcoming")
      return a.status === "pending" && (!a.dueDate || a.dueDate > todayIso);
    if (actFilter === "pending") return a.status === "pending";
    if (actFilter === "completed") return a.status === "completed";
    return true;
  });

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
            className="rounded-xl bg-card border-border text-sm text-foreground"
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
            className="rounded-xl bg-card border-border text-xs font-semibold gap-1.5 hover:border-primary/40"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-primary" />
            <span>Edições ({events.length})</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Internal Navigation Tabs */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                active
                  ? "bg-primary/15 text-primary border-primary/30"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 1. VISÃO GERAL */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => {
                setSpStageFilter("all");
                setTab("sponsorships");
              }}
              className="p-4 rounded-2xl bg-card border border-border text-left space-y-1 hover:border-primary/40"
            >
              <div className="text-xs font-mono text-muted-foreground">
                Oportunidades totais
              </div>
              <div className="text-2xl font-bold text-foreground">
                {reports?.totalOpportunities ?? 0}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpStageFilter("open");
                setTab("sponsorships");
              }}
              className="p-4 rounded-2xl bg-card border border-border text-left space-y-1 hover:border-primary/40"
            >
              <div className="text-xs font-mono text-muted-foreground">
                Em aberto
              </div>
              <div className="text-2xl font-bold text-foreground">
                {reports?.openOpportunities ?? 0}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpStageFilter("confirmed");
                setTab("sponsorships");
              }}
              className="p-4 rounded-2xl bg-card border border-border text-left space-y-1 hover:border-primary/40"
            >
              <div className="text-xs font-mono text-muted-foreground">
                Confirmadas
              </div>
              <div className="text-2xl font-bold text-emerald-400">
                {reports?.confirmedOpportunities ?? 0}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActFilter("pending");
                setTab("activities");
              }}
              className="p-4 rounded-2xl bg-card border border-border text-left space-y-1 hover:border-primary/40"
            >
              <div className="text-xs font-mono text-muted-foreground">
                Atividades pendentes
              </div>
              <div className="text-2xl font-bold text-foreground">
                {reports?.pendingActivities ?? 0}
              </div>
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <AlertCircle className="w-4 h-4 text-amber-400" />
              <span>Precisa da sua atenção</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActFilter("pending");
                  setTab("activities");
                }}
                className="p-3 rounded-xl bg-background border border-border text-left hover:border-primary/40"
              >
                <div className="text-muted-foreground">Retornos pendentes</div>
                <div className="text-lg font-bold text-foreground">
                  {reports?.pendingActivities ?? 0}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpStageFilter("open");
                  setTab("sponsorships");
                }}
                className="p-3 rounded-xl bg-background border border-border text-left hover:border-primary/40"
              >
                <div className="text-muted-foreground">
                  Oportunidades sem próximo passo
                </div>
                <div className="text-lg font-bold text-foreground">
                  {reports?.opportunitiesWithoutNextAction ?? 0}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpView("deliverables");
                  setTab("sponsorships");
                }}
                className="p-3 rounded-xl bg-background border border-border text-left hover:border-primary/40"
              >
                <div className="text-muted-foreground">
                  Contrapartidas pendentes
                </div>
                <div className="text-lg font-bold text-foreground">
                  {reports?.pendingDeliverables ?? 0}
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. CONTATOS */}
      {tab === "contacts" && (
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
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Novo contato</span>
              </button>
            </div>
          </form>

          {duplicateWarning.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Possível contato duplicado encontrado (
                  {duplicateWarning[0]!.name}
                  {duplicateWarning[0]!.email
                    ? ` · ${duplicateWarning[0]!.email}`
                    : ""}
                  )
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedContact(duplicateWarning[0]!);
                    setEditingContact(false);
                    setDuplicateWarning([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-background border border-border text-foreground font-semibold"
                >
                  Abrir contato existente
                </button>
                <button
                  type="button"
                  onClick={() => void saveNewContact()}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold"
                >
                  Salvar mesmo assim
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateWarning([])}
                  className="px-3 py-1.5 rounded-lg bg-transparent text-muted-foreground"
                >
                  Cancelar
                </button>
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
            <button
              type="button"
              onClick={() => {
                setCsvPreview(null);
                setShowCsvModal(true);
              }}
              className="px-3 py-2 rounded-xl bg-card border border-border text-xs font-semibold flex items-center gap-1.5 hover:border-primary/40"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar CSV</span>
            </button>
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
              <div className="p-6 rounded-xl bg-card border border-dashed border-border text-center text-sm text-muted-foreground">
                {searchQuery
                  ? "Nenhum contato encontrado para esta busca."
                  : "Nenhum contato cadastrado ainda."}
              </div>
            ) : (
              contacts.map((c) => {
                const org = orgs.find((o) => o.id === c.organizationId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedContact(c);
                      setEditingContact(false);
                    }}
                    className="w-full text-left p-3.5 rounded-xl bg-card hover:border-primary/40 border border-border flex items-center justify-between text-sm transition-colors"
                  >
                    <div>
                      <div className="font-semibold text-foreground">
                        {c.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {[org?.name, c.email, c.phone]
                          .filter(Boolean)
                          .join(" · ") || "Sem detalhes"}
                      </div>
                    </div>
                    <span className="text-xs font-mono text-primary">
                      Ver ficha →
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. ORGANIZAÇÕES */}
      {tab === "organizations" && (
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
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nova organização</span>
              </button>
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
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrg(o);
                    setEditingOrg(false);
                  }}
                  className="p-4 rounded-xl bg-card hover:border-primary/40 border border-border text-left flex items-center justify-between transition-colors"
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
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. RELACIONAMENTOS */}
      {tab === "relationships" && (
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
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Novo relacionamento</span>
              </button>
            </div>
          </form>

          <div className="text-xs text-muted-foreground space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span>Não encontrou o contato?</span>
              <button
                type="button"
                onClick={() => setShowInlineRelContact((v) => !v)}
                className="text-primary underline font-semibold"
              >
                {showInlineRelContact
                  ? "Fechar criação rápida"
                  : "Criar contato aqui e vincular"}
              </button>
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
                <button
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
                    showToast(
                      `Contato "${created.name}" criado e selecionado.`,
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                >
                  Salvar e selecionar
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {relationships.length === 0 ? (
              <div className="p-6 rounded-xl bg-card border border-dashed border-border text-center text-sm text-muted-foreground">
                {selectedEventId
                  ? "Nenhum relacionamento cadastrado para esta edição."
                  : "Nenhum relacionamento cadastrado em todas as edições."}
              </div>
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
      )}

      {/* 5. PATROCÍNIOS */}
      {tab === "sponsorships" && (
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
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
              >
                Novo patrocínio
              </button>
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
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSpStageFilter(f.id);
                    if (spView === "deliverables") setSpView("list");
                  }}
                  className={`px-3 py-1.5 rounded-lg border font-semibold ${
                    spStageFilter === f.id && spView !== "deliverables"
                      ? "bg-primary/15 text-primary border-primary/30"
                      : "bg-card text-muted-foreground border-border"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSpView("list")}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 ${
                  spView === "list"
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-card text-muted-foreground border-border"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setSpView("kanban")}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold hidden md:flex items-center gap-1 ${
                  spView === "kanban"
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-card text-muted-foreground border-border"
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Funil</span>
              </button>
              <button
                type="button"
                onClick={() => setSpView("deliverables")}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold ${
                  spView === "deliverables"
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-card text-muted-foreground border-border"
                }`}
              >
                Contrapartidas a cumprir ({pendingDeliverables.length})
              </button>
            </div>
          </div>

          {spView === "deliverables" && (
            <div className="space-y-2">
              {pendingDeliverables.length === 0 ? (
                <div className="p-6 rounded-xl bg-card border border-dashed border-border text-center text-sm text-muted-foreground">
                  Nenhuma contrapartida pendente no momento.
                </div>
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
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                        Pendente
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {spView === "kanban" && (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto">
              {(Object.keys(STAGE_LABELS) as SponsorshipStage[]).map(
                (stage) => {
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
                        const org = orgs.find(
                          (o) => o.id === sp.organizationId,
                        );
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
                            <Select
                              aria-label="Mover etapa"
                              value={sp.stage}
                              onChange={async (e) => {
                                const nextStage = e.target
                                  .value as SponsorshipStage;
                                if (nextStage === "closed_lost") {
                                  setLostPrompt({ spId: sp.id, reason: "" });
                                  return;
                                }
                                await crmApi.updateSponsorshipStage(sp.id, {
                                  stage: nextStage,
                                  actor: "Equipe",
                                  confirmedAmount:
                                    nextStage === "confirmed"
                                      ? sp.proposedAmount
                                      : undefined,
                                });
                                await loadAll(selectedEventId || undefined);
                              }}
                              className="w-full px-2 py-1 rounded bg-card border border-border text-[11px]"
                            >
                              {Object.entries(STAGE_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </Select>
                          </div>
                        );
                      })}
                    </div>
                  );
                },
              )}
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
                          Proposto:{" "}
                          {formatCurrency(sp.proposedAmount, sp.currency)}
                          {sp.stage === "confirmed" &&
                            ` · Confirmado: ${formatCurrency(sp.confirmedAmount, sp.currency)}`}
                          {sp.lostReason && ` · Motivo: ${sp.lostReason}`}
                          {sp.nextAction && ` · Próx.: ${sp.nextAction}`}
                        </div>
                      </div>
                      <Select
                        aria-label="Etapa do patrocínio"
                        value={sp.stage}
                        onChange={async (e) => {
                          const nextStage = e.target.value as SponsorshipStage;
                          if (nextStage === "closed_lost") {
                            setLostPrompt({ spId: sp.id, reason: "" });
                            return;
                          }
                          await crmApi.updateSponsorshipStage(sp.id, {
                            stage: nextStage,
                            actor: "Equipe",
                            confirmedAmount:
                              nextStage === "confirmed"
                                ? sp.proposedAmount
                                : undefined,
                          });
                          await loadAll(selectedEventId || undefined);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs"
                      >
                        {Object.entries(STAGE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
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
                          <button
                            type="button"
                            onClick={async () => {
                              const desc = (
                                deliverableInput[sp.id] || ""
                              ).trim();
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
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. ATIVIDADES */}
      {tab === "activities" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateActivity}
            className="p-4 rounded-2xl bg-card border border-border space-y-3"
          >
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setActMode("schedule")}
                className={`px-3 py-1.5 rounded-lg border font-semibold ${
                  actMode === "schedule"
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-background text-muted-foreground border-border"
                }`}
              >
                Agendar atividade
              </button>
              <button
                type="button"
                onClick={() => setActMode("log")}
                className={`px-3 py-1.5 rounded-lg border font-semibold ${
                  actMode === "log"
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-background text-muted-foreground border-border"
                }`}
              >
                Registrar interação realizada
              </button>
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

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
            >
              {actMode === "schedule"
                ? "Agendar atividade"
                : "Registrar interação"}
            </button>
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
              <button
                key={f.id}
                type="button"
                onClick={() => setActFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg border font-semibold ${
                  actFilter === f.id
                    ? "bg-primary/15 text-primary border-primary/30"
                    : "bg-card text-muted-foreground border-border"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredActivities.length === 0 ? (
              <div className="p-6 rounded-xl bg-card border border-dashed border-border text-center text-sm text-muted-foreground">
                Nenhuma atividade neste filtro.
              </div>
            ) : (
              filteredActivities.map((a) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-xl bg-card border border-border flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <div className="font-semibold text-foreground">
                      {a.subject}
                    </div>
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
                          <button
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
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRescheduleId(a.id);
                            setRescheduleDate(a.dueDate || todayIso);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-background border border-border text-xs flex items-center gap-1"
                        >
                          <CalendarClock className="w-3 h-3" />
                          <span>Reagendar</span>
                        </button>
                      )}
                      <button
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
                      </button>
                      <button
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
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-mono text-muted-foreground">
                      {a.status === "completed"
                        ? "Concluída"
                        : a.status === "canceled"
                          ? "Cancelada"
                          : "Registrada"}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 7. RELATÓRIOS */}
      {tab === "reports" && reports && (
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
            {Object.entries(reports.totalsByCurrency || {}).map(
              ([curr, vals]: [string, any]) => (
                <div key={curr} className="space-y-1">
                  <div className="font-mono font-bold text-primary">{curr}</div>
                  <div>
                    Em negociação: {formatCurrency(vals.proposedOpen, curr)}
                  </div>
                  <div>Confirmado: {formatCurrency(vals.confirmed, curr)}</div>
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {/* Ficha de Contato (Drawer/Modal) */}
      {selectedContact && (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <div className="w-full max-w-md bg-card border-l border-border p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="text-lg font-bold text-foreground">
                {selectedContact.name}
              </h2>
              <div className="flex items-center gap-1">
                <button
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
                </button>
                <button
                  type="button"
                  title="Arquivar contato"
                  onClick={async () => {
                    await crmApi.archiveContact(selectedContact.id);
                    setSelectedContact(null);
                    showToast("Contato arquivado.");
                    await loadAll(selectedEventId || undefined);
                  }}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <Archive className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedContact(null)}
                  className="p-1.5 rounded-lg hover:bg-muted"
                >
                  <X className="w-5 h-5" />
                </button>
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
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await crmApi.updateContact(
                        selectedContact.id,
                        editContactForm,
                      );
                      setSelectedContact(updated);
                      setEditingContact(false);
                      showToast("Contato atualizado.");
                      await loadAll(selectedEventId || undefined);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold"
                  >
                    Salvar alterações
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingContact(false)}
                    className="px-3 py-1.5 rounded-lg bg-muted text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground space-y-1">
                {selectedContact.roleTitle && (
                  <div>Cargo: {selectedContact.roleTitle}</div>
                )}
                {selectedContact.email && (
                  <div>E-mail: {selectedContact.email}</div>
                )}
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
              <button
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
              </button>
              <button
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
              </button>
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
                    <div className="font-semibold text-foreground">
                      {a.subject}
                    </div>
                    <div className="text-muted-foreground">
                      {a.status === "completed"
                        ? "Concluída"
                        : a.status === "pending"
                          ? "Pendente"
                          : "Registrada"}{" "}
                      · {a.owner}
                      {a.dueDate ? ` · ${a.dueDate}` : ""}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Ficha de Organização (Drawer/Modal) */}
      {selectedOrg && (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <div className="w-full max-w-md bg-card border-l border-border p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="text-lg font-bold text-foreground">
                {selectedOrg.name}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Editar organização"
                  onClick={() => {
                    setEditOrgForm({
                      name: selectedOrg.name,
                      website: selectedOrg.website || "",
                      notes: selectedOrg.notes || "",
                    });
                    setEditingOrg((v) => !v);
                  }}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Arquivar organização"
                  onClick={async () => {
                    try {
                      await crmApi.archiveOrganization(selectedOrg.id);
                      setSelectedOrg(null);
                      showToast("Organização arquivada.");
                      await loadAll(selectedEventId || undefined);
                    } catch (err) {
                      showError(
                        err instanceof Error
                          ? err.message
                          : "Não foi possível arquivar.",
                      );
                    }
                  }}
                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                >
                  <Archive className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrg(null)}
                  className="p-1.5 rounded-lg hover:bg-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {editingOrg ? (
              <div className="space-y-2.5 text-xs">
                <Input
                  type="text"
                  value={editOrgForm.name}
                  onChange={(e) =>
                    setEditOrgForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Nome"
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border"
                />
                <Input
                  type="text"
                  value={editOrgForm.website}
                  onChange={(e) =>
                    setEditOrgForm((p) => ({ ...p, website: e.target.value }))
                  }
                  placeholder="Site"
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border"
                />
                <Textarea
                  value={editOrgForm.notes}
                  onChange={(e) =>
                    setEditOrgForm((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="Observações"
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await crmApi.updateOrganization(
                        selectedOrg.id,
                        editOrgForm,
                      );
                      setSelectedOrg(updated);
                      setEditingOrg(false);
                      showToast("Organização atualizada.");
                      await loadAll(selectedEventId || undefined);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingOrg(false)}
                    className="px-3 py-1.5 rounded-lg bg-muted text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              selectedOrg.website && (
                <div className="text-xs text-muted-foreground">
                  Site: {selectedOrg.website}
                </div>
              )
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewSpOrgId(selectedOrg.id);
                  setSpView("list");
                  setSelectedOrg(null);
                  setTab("sponsorships");
                }}
                className="px-3 py-1.5 rounded-lg bg-primary/15 text-primary border border-primary/30 text-xs font-semibold"
              >
                Nova oportunidade para próxima edição
              </button>
              <button
                type="button"
                onClick={() => {
                  setActOrgId(selectedOrg.id);
                  setActMode("schedule");
                  setSelectedOrg(null);
                  setTab("activities");
                }}
                className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-semibold"
              >
                Agendar atividade
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
                Contatos vinculados
              </div>
              {contacts
                .filter((c) => c.organizationId === selectedOrg.id)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrg(null);
                      setSelectedContact(c);
                      setEditingContact(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-background border border-border text-xs hover:border-primary/40 flex items-center justify-between"
                  >
                    <span>{c.name}</span>
                    <span className="text-primary font-mono">Ver ficha →</span>
                  </button>
                ))}
            </div>
            <div className="space-y-2">
              <div className="text-xs font-mono uppercase text-muted-foreground font-bold">
                Patrocínios entre edições
              </div>
              {sponsorships
                .filter((s) => s.organizationId === selectedOrg.id)
                .map((s) => {
                  const ev = events.find((e) => e.id === s.eventEditionId);
                  return (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-xl bg-background border border-border text-xs"
                    >
                      <div className="font-semibold text-foreground">
                        {ev?.label} · {STAGE_LABELS[s.stage]}
                      </div>
                      <div className="text-muted-foreground">
                        Proposto: {formatCurrency(s.proposedAmount, s.currency)}
                        {s.stage === "confirmed" &&
                          ` · Confirmado: ${formatCurrency(s.confirmedAmount, s.currency)}`}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Importar CSV */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Importar Contatos via CSV
              </h3>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="p-1 rounded-lg hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Colunas aceitas:{" "}
              <code>nome,email,telefone,cargo,organizacao</code>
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
              <button
                type="button"
                onClick={async () => {
                  if (!csvText.trim()) return;
                  const res = await crmApi.importContactsCsv(csvText, true);
                  setCsvPreview(res);
                }}
                className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-semibold"
              >
                Pré-visualizar
              </button>
              <button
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
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Motivo de Perda */}
      {lostPrompt && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border p-5 space-y-4">
            <h3 className="text-base font-bold text-foreground">
              Encerrar oportunidade sem acordo
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-mono text-muted-foreground">
                Motivo do encerramento (opcional)
              </label>
              <Input
                type="text"
                value={lostPrompt.reason}
                onChange={(e) =>
                  setLostPrompt({ ...lostPrompt, reason: e.target.value })
                }
                placeholder="Ex: Orçamento fechado para este trimestre"
                className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLostPrompt(null)}
                className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await crmApi.updateSponsorshipStage(lostPrompt.spId, {
                    stage: "closed_lost",
                    actor: "Equipe",
                    lostReason: lostPrompt.reason.trim() || undefined,
                  });
                  setLostPrompt(null);
                  showToast("Oportunidade encerrada sem acordo.");
                  await loadAll(selectedEventId || undefined);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
              >
                Confirmar encerramento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Concluir + Agendar Próximo Passo */}
      {completeModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border p-5 space-y-4">
            <h3 className="text-base font-bold text-foreground">
              Concluir atividade: {completeModal.act.subject}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-mono text-muted-foreground">
                  Resultado *
                </label>
                <Input
                  type="text"
                  value={completeModal.outcome}
                  onChange={(e) =>
                    setCompleteModal({
                      ...completeModal,
                      outcome: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-muted-foreground">
                  Agendar próximo acompanhamento (opcional)
                </label>
                <Input
                  type="text"
                  value={completeModal.nextSubject}
                  onChange={(e) =>
                    setCompleteModal({
                      ...completeModal,
                      nextSubject: e.target.value,
                    })
                  }
                  placeholder="Ex: Cobrar assinatura do contrato"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
                />
              </div>
              {completeModal.nextSubject.trim() && (
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground">
                    Prazo do próximo acompanhamento
                  </label>
                  <Input
                    type="date"
                    value={completeModal.nextDueDate}
                    onChange={(e) =>
                      setCompleteModal({
                        ...completeModal,
                        nextDueDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompleteModal(null)}
                className="px-3.5 py-2 rounded-xl bg-background border border-border text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!completeModal.outcome.trim()) return;
                  await crmApi.completeActivity(completeModal.act.id, {
                    outcome: completeModal.outcome.trim(),
                    nextSubject: completeModal.nextSubject.trim() || undefined,
                    nextDueDate: completeModal.nextDueDate || undefined,
                    owner: completeModal.act.owner,
                  });
                  setCompleteModal(null);
                  showToast("Atividade concluída.");
                  await loadAll(selectedEventId || undefined);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Confirmar conclusão
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Gerenciar Edições */}
      {showEventsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Edições de Eventos
              </h3>
              <button
                type="button"
                onClick={() => setShowEventsModal(false)}
                className="p-1 rounded-lg hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newEventName.trim() || !newEventEdition.trim()) return;
                const created = await crmApi.createEvent({
                  eventName: newEventName.trim(),
                  edition: newEventEdition.trim(),
                });
                setNewEventName("");
                setNewEventEdition("");
                setSelectedEventId(created.id);
                showToast(`Edição "${created.label}" cadastrada.`);
                await loadAll(created.id);
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <Input
                type="text"
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                placeholder="Evento (ex: DevFest)"
                required
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-background border border-border text-xs"
              />
              <Input
                type="text"
                value={newEventEdition}
                onChange={(e) => setNewEventEdition(e.target.value)}
                placeholder="Edição (ex: 2026)"
                required
                className="px-3 py-2 rounded-xl bg-background border border-border text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-3 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold"
              >
                + Cadastrar edição
              </button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {events.length === 0 ? (
                <div className="text-xs text-muted-foreground text-center py-4">
                  Nenhuma edição cadastrada ainda. Cadastre acima para vincular
                  relacionamentos e patrocínios.
                </div>
              ) : (
                events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-xl bg-background border border-border flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-foreground">
                      {ev.label}
                    </span>
                    <button
                      type="button"
                      title="Remover edição"
                      onClick={async () => {
                        try {
                          await crmApi.deleteEvent(ev.id);
                          if (selectedEventId === ev.id) {
                            setSelectedEventId("");
                          }
                          showToast(`Edição "${ev.label}" removida.`);
                          await loadAll(
                            selectedEventId === ev.id
                              ? undefined
                              : selectedEventId || undefined,
                          );
                        } catch (err) {
                          showError(
                            err instanceof Error
                              ? err.message
                              : "Não foi possível remover.",
                          );
                        }
                      }}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
