import { useEffect, useState, useRef } from "react";
import { crmApi } from "./client.js";
import type {
  CrmActivity,
  CrmContact,
  CrmEventEdition,
  CrmOrganization,
  CrmRelationship,
  CrmSponsorship,
  RelationshipRole,
  SponsorshipStage,
} from "../domain/crm-models.js";
import type { CrmService } from "../application/crm-service.js";
export type CrmTab =
  | "overview"
  | "contacts"
  | "organizations"
  | "relationships"
  | "sponsorships"
  | "activities"
  | "reports";

export function useCrm() {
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
  const [reports, setReports] = useState<ReturnType<
    CrmService["getReports"]
  > | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [notice, setNotice] = useState<{
    variant: "success" | "error";
    title: string;
  } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => setNotice(null),
      notice.variant === "success" ? 3500 : 4500,
    );
    return () => clearTimeout(timer);
  }, [notice]);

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
  const relOwner = "Equipe";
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
  const newSpCurrency = "BRL";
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
  const actType = "task";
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

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const request = useRef(0);
  const loadAll = async (evId?: string) => {
    const id = ++request.current;
    setLoading(true);
    setLoadError(false);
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
      if (id !== request.current) return;
      setEvents(evList);
      setContacts(cntList);
      setOrgs(orgList);
      setRelationships(relList);
      setSponsorships(spList);
      setActivities(actList);
      setPendingDeliverables(delList);
      setReports(rep);
    } catch {
      if (id === request.current) setLoadError(true);
    } finally {
      if (id === request.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(selectedEventId || undefined);
  }, [selectedEventId, searchQuery]);

  const showToast = (title: string) => setNotice({ variant: "success", title });
  const showError = (title: string) => setNotice({ variant: "error", title });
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

  return {
    tab,
    setTab,
    events,
    selectedEventId,
    setSelectedEventId,
    contacts,
    orgs,
    relationships,
    sponsorships,
    activities,
    pendingDeliverables,
    reports,
    searchQuery,
    setSearchQuery,
    notice,
    selectedContact,
    setSelectedContact,
    editingContact,
    setEditingContact,
    editContactForm,
    setEditContactForm,
    selectedOrg,
    setSelectedOrg,
    editingOrg,
    setEditingOrg,
    editOrgForm,
    setEditOrgForm,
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
    showCsvModal,
    setShowCsvModal,
    csvText,
    setCsvText,
    csvPreview,
    setCsvPreview,
    newOrgName,
    setNewOrgName,
    newOrgWebsite,
    setNewOrgWebsite,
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
    lostPrompt,
    setLostPrompt,
    actMode,
    setActMode,
    actSubject,
    setActSubject,
    actDueDate,
    setActDueDate,
    actOwner,
    setActOwner,
    actContactId,
    setActContactId,
    setActOrgId,
    actFilter,
    setActFilter,
    completeModal,
    setCompleteModal,
    rescheduleId,
    setRescheduleId,
    rescheduleDate,
    setRescheduleDate,
    showEventsModal,
    setShowEventsModal,
    newEventName,
    setNewEventName,
    newEventEdition,
    setNewEventEdition,
    loadAll,
    showToast,
    showError,
    saveNewContact,
    handleCreateContact,
    handleCreateOrg,
    handleCreateRelationship,
    handleCreateSponsorship,
    handleCreateActivity,
    filteredSponsorships,
    todayIso,
    filteredActivities,
    loading,
    loadError,
  };
}
export type CrmModel = ReturnType<typeof useCrm>;
