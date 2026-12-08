import type {
  CrmActivity,
  CrmContact,
  CrmEventEdition,
  CrmOrganization,
  CrmRelationship,
  CrmSponsorship,
  RelationshipRole,
  SponsorshipStage,
  SponsorshipType,
} from "../domain/crm-models.js";

function getBaseUrl(): string {
  if (typeof window !== "undefined") return "";
  return "http://localhost:3002";
}

export const crmApi = {
  async listEvents(): Promise<CrmEventEdition[]> {
    const res = await fetch(`${getBaseUrl()}/api/crm/events`);
    if (!res.ok) throw new Error("Erro ao carregar eventos");
    return res.json();
  },
  async createEvent(input: {
    eventName: string;
    edition: string;
  }): Promise<CrmEventEdition> {
    const res = await fetch(`${getBaseUrl()}/api/crm/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao cadastrar edição");
    return res.json();
  },
  async deleteEvent(id: string): Promise<void> {
    const res = await fetch(`${getBaseUrl()}/api/crm/events/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erro ao remover edição");
    }
  },
  async listOrganizations(): Promise<CrmOrganization[]> {
    const res = await fetch(`${getBaseUrl()}/api/crm/organizations`);
    if (!res.ok) throw new Error("Erro ao carregar organizações");
    return res.json();
  },
  async createOrganization(input: {
    name: string;
    website?: string;
    notes?: string;
  }): Promise<CrmOrganization> {
    const res = await fetch(`${getBaseUrl()}/api/crm/organizations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao criar organização");
    return res.json();
  },
  async updateOrganization(
    id: string,
    input: { name?: string; website?: string; notes?: string },
  ): Promise<CrmOrganization> {
    const res = await fetch(`${getBaseUrl()}/api/crm/organizations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao atualizar organização");
    return res.json();
  },
  async archiveOrganization(id: string): Promise<CrmOrganization> {
    const res = await fetch(
      `${getBaseUrl()}/api/crm/organizations/${id}/archive`,
      { method: "POST" },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Erro ao arquivar organização");
    }
    return res.json();
  },
  async listContacts(query?: string): Promise<CrmContact[]> {
    const qs = query ? `?q=${encodeURIComponent(query)}` : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar contatos");
    return res.json();
  },
  async checkDuplicateContacts(input: {
    name: string;
    email?: string;
  }): Promise<CrmContact[]> {
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts/duplicates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) return [];
    return res.json();
  },
  async createContact(input: {
    name: string;
    email?: string;
    phone?: string;
    roleTitle?: string;
    organizationId?: string;
    notes?: string;
  }): Promise<CrmContact> {
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao criar contato");
    return res.json();
  },
  async updateContact(
    id: string,
    input: {
      name?: string;
      email?: string;
      phone?: string;
      roleTitle?: string;
      organizationId?: string;
      notes?: string;
    },
  ): Promise<CrmContact> {
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao atualizar contato");
    return res.json();
  },
  async archiveContact(id: string): Promise<CrmContact> {
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts/${id}/archive`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Erro ao arquivar contato");
    return res.json();
  },
  async importContactsCsv(csv: string, dryRun = true) {
    const res = await fetch(`${getBaseUrl()}/api/crm/contacts/import-csv`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv, dryRun }),
    });
    if (!res.ok) throw new Error("Erro ao importar CSV");
    return res.json() as Promise<{
      totalRows: number;
      newRows: Array<{
        row: number;
        name: string;
        email?: string;
        phone?: string;
        roleTitle?: string;
        organizationName?: string;
      }>;
      duplicates: Array<{
        row: number;
        name: string;
        email?: string;
        reason: string;
      }>;
      errors: Array<{ row: number; message: string }>;
      createdCount: number;
    }>;
  },
  getExportContactsCsvUrl(query?: string) {
    const qs = query ? `?q=${encodeURIComponent(query)}` : "";
    return `${getBaseUrl()}/api/crm/contacts/export-csv${qs}`;
  },
  async listRelationships(eventEditionId?: string): Promise<CrmRelationship[]> {
    const qs = eventEditionId
      ? `?eventEditionId=${encodeURIComponent(eventEditionId)}`
      : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/relationships${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar relacionamentos");
    return res.json();
  },
  async createRelationship(input: {
    contactId: string;
    eventEditionId: string;
    role: RelationshipRole;
    stage: string;
    owner: string;
    nextStep?: string;
  }): Promise<CrmRelationship> {
    const res = await fetch(`${getBaseUrl()}/api/crm/relationships`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao criar relacionamento");
    return res.json();
  },
  async listSponsorships(eventEditionId?: string): Promise<CrmSponsorship[]> {
    const qs = eventEditionId
      ? `?eventEditionId=${encodeURIComponent(eventEditionId)}`
      : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/sponsorships${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar patrocínios");
    return res.json();
  },
  async createSponsorship(input: {
    organizationId: string;
    eventEditionId: string;
    owner: string;
    tier?: string;
    type: SponsorshipType;
    proposedAmount: number;
    currency?: string;
    nextAction?: string;
  }): Promise<CrmSponsorship> {
    const res = await fetch(`${getBaseUrl()}/api/crm/sponsorships`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao criar patrocínio");
    return res.json();
  },
  async updateSponsorshipStage(
    id: string,
    input: {
      stage: SponsorshipStage;
      actor: string;
      confirmedAmount?: number;
      lostReason?: string;
    },
  ): Promise<CrmSponsorship> {
    const res = await fetch(
      `${getBaseUrl()}/api/crm/sponsorships/${id}/stage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) throw new Error("Erro ao atualizar etapa");
    return res.json();
  },
  async addDeliverable(
    sponsorshipId: string,
    input: { description: string; owner: string; dueDate?: string },
  ): Promise<CrmSponsorship> {
    const res = await fetch(
      `${getBaseUrl()}/api/crm/sponsorships/${sponsorshipId}/deliverables`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) throw new Error("Erro ao adicionar contrapartida");
    return res.json();
  },
  async toggleDeliverable(
    sponsorshipId: string,
    deliverableId: string,
    status: "pending" | "in_progress" | "completed",
  ): Promise<CrmSponsorship> {
    const res = await fetch(
      `${getBaseUrl()}/api/crm/sponsorships/${sponsorshipId}/deliverables/${deliverableId}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    if (!res.ok) throw new Error("Erro ao atualizar contrapartida");
    return res.json();
  },
  async listPendingDeliverables(eventEditionId?: string) {
    const qs = eventEditionId
      ? `?eventEditionId=${encodeURIComponent(eventEditionId)}`
      : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/deliverables${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar contrapartidas");
    return res.json() as Promise<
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
    >;
  },
  async listActivities(eventEditionId?: string): Promise<CrmActivity[]> {
    const qs = eventEditionId
      ? `?eventEditionId=${encodeURIComponent(eventEditionId)}`
      : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/activities${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar atividades");
    return res.json();
  },
  async createActivity(input: {
    type: CrmActivity["type"];
    status?: CrmActivity["status"];
    subject: string;
    outcome?: string;
    owner: string;
    dueDate?: string;
    eventEditionId?: string;
    contactId?: string;
    organizationId?: string;
  }): Promise<CrmActivity> {
    const res = await fetch(`${getBaseUrl()}/api/crm/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao criar atividade");
    return res.json();
  },
  async updateActivity(
    id: string,
    input: {
      subject?: string;
      owner?: string;
      dueDate?: string;
      status?: CrmActivity["status"];
      outcome?: string;
    },
  ): Promise<CrmActivity> {
    const res = await fetch(`${getBaseUrl()}/api/crm/activities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error("Erro ao atualizar atividade");
    return res.json();
  },
  async completeActivity(
    id: string,
    input: {
      outcome: string;
      nextSubject?: string;
      nextDueDate?: string;
      owner: string;
    },
  ) {
    const res = await fetch(
      `${getBaseUrl()}/api/crm/activities/${id}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) throw new Error("Erro ao concluir atividade");
    return res.json();
  },
  async getReports(eventEditionId?: string) {
    const qs = eventEditionId
      ? `?eventEditionId=${encodeURIComponent(eventEditionId)}`
      : "";
    const res = await fetch(`${getBaseUrl()}/api/crm/reports${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar relatórios");
    return res.json();
  },
};
