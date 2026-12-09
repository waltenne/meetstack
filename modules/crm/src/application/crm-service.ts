import {
  normalizeSearchText,
  type ActivityStatus,
  type ActivityType,
  type CrmActivity,
  type CrmContact,
  type CrmDeliverable,
  type CrmEventEdition,
  type CrmOrganization,
  type CrmRelationship,
  type CrmSponsorship,
  type RelationshipRole,
  type SponsorshipStage,
  type SponsorshipType,
} from "../domain/crm-models.js";

export class CrmError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "CrmError";
  }
}

export class CrmService {
  private events: CrmEventEdition[] = [];
  private organizations: CrmOrganization[] = [];
  private contacts: CrmContact[] = [];
  private relationships: CrmRelationship[] = [];
  private sponsorships: CrmSponsorship[] = [];
  private activities: CrmActivity[] = [];

  listEvents(workspaceId = "default"): CrmEventEdition[] {
    return this.events.filter((e) => e.workspaceId === workspaceId);
  }

  createEvent(
    input: { eventName: string; edition: string },
    workspaceId = "default",
  ): CrmEventEdition {
    const eventName = input.eventName.trim();
    const edition = input.edition.trim();
    if (!eventName || !edition) {
      throw new CrmError("Nome do evento e edição são obrigatórios");
    }
    const ev: CrmEventEdition = {
      id: `ev-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      eventName,
      edition,
      label: `${eventName} ${edition}`,
    };
    this.events.push(ev);
    return ev;
  }

  deleteEvent(id: string, workspaceId = "default"): void {
    const idx = this.events.findIndex(
      (e) => e.id === id && e.workspaceId === workspaceId,
    );
    if (idx === -1) throw new CrmError("Edição não encontrada", 404);
    const hasLinks =
      this.relationships.some(
        (r) =>
          r.workspaceId === workspaceId &&
          !r.archived &&
          r.eventEditionId === id,
      ) ||
      this.sponsorships.some(
        (s) => s.workspaceId === workspaceId && s.eventEditionId === id,
      );
    if (hasLinks) {
      throw new CrmError(
        "Não é possível remover uma edição com relacionamentos ou patrocínios vinculados.",
        409,
      );
    }
    this.events.splice(idx, 1);
  }

  listOrganizations(workspaceId = "default"): CrmOrganization[] {
    return this.organizations.filter(
      (o) => o.workspaceId === workspaceId && !o.archived,
    );
  }

  createOrganization(
    input: { name: string; website?: string; notes?: string },
    workspaceId = "default",
  ): CrmOrganization {
    const name = input.name.trim();
    if (!name) throw new CrmError("Nome da organização é obrigatório");
    const org: CrmOrganization = {
      id: `org-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      name,
      website: input.website?.trim(),
      notes: input.notes?.trim(),
      archived: false,
      createdAt: Date.now(),
    };
    this.organizations.push(org);
    return org;
  }

  updateOrganization(
    id: string,
    input: { name?: string; website?: string; notes?: string },
    workspaceId = "default",
  ): CrmOrganization {
    const org = this.organizations.find(
      (o) => o.id === id && o.workspaceId === workspaceId && !o.archived,
    );
    if (!org) throw new CrmError("Organização não encontrada", 404);
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new CrmError("Nome da organização é obrigatório");
      org.name = name;
    }
    if (input.website !== undefined) org.website = input.website.trim();
    if (input.notes !== undefined) org.notes = input.notes.trim();
    return org;
  }

  archiveOrganization(id: string, workspaceId = "default"): CrmOrganization {
    const org = this.organizations.find(
      (o) => o.id === id && o.workspaceId === workspaceId,
    );
    if (!org) throw new CrmError("Organização não encontrada", 404);
    const openSponsorships = this.sponsorships.filter(
      (s) =>
        s.workspaceId === workspaceId &&
        s.organizationId === id &&
        s.stage !== "closed_lost" &&
        s.stage !== "confirmed",
    );
    if (openSponsorships.length > 0) {
      throw new CrmError(
        "Organização possui patrocínios em andamento. Encerre ou conclua antes de arquivar.",
        409,
      );
    }
    org.archived = true;
    return org;
  }

  listContacts(workspaceId = "default", query?: string): CrmContact[] {
    const active = this.contacts.filter(
      (c) => c.workspaceId === workspaceId && !c.archived,
    );
    if (!query?.trim()) return active;
    const q = normalizeSearchText(query);
    return active.filter((c) => {
      const org = c.organizationId
        ? this.organizations.find((o) => o.id === c.organizationId)
        : undefined;
      return (
        normalizeSearchText(c.name).includes(q) ||
        (c.email && normalizeSearchText(c.email).includes(q)) ||
        (c.phone && normalizeSearchText(c.phone).includes(q)) ||
        (org && normalizeSearchText(org.name).includes(q))
      );
    });
  }

  findDuplicateContacts(
    input: { name: string; email?: string },
    workspaceId = "default",
  ): CrmContact[] {
    const normName = normalizeSearchText(input.name);
    const normEmail = input.email ? normalizeSearchText(input.email) : "";
    return this.contacts.filter(
      (c) =>
        c.workspaceId === workspaceId &&
        !c.archived &&
        ((normEmail && c.email && normalizeSearchText(c.email) === normEmail) ||
          normalizeSearchText(c.name) === normName),
    );
  }

  createContact(
    input: {
      name: string;
      email?: string;
      phone?: string;
      roleTitle?: string;
      organizationId?: string;
      notes?: string;
    },
    workspaceId = "default",
  ): CrmContact {
    const name = input.name.trim();
    if (!name) throw new CrmError("Nome do contato é obrigatório");
    const contact: CrmContact = {
      id: `cnt-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      name,
      email: input.email?.trim(),
      phone: input.phone?.trim(),
      roleTitle: input.roleTitle?.trim(),
      organizationId: input.organizationId,
      notes: input.notes?.trim(),
      archived: false,
      createdAt: Date.now(),
    };
    this.contacts.push(contact);
    return contact;
  }

  updateContact(
    id: string,
    input: {
      name?: string;
      email?: string;
      phone?: string;
      roleTitle?: string;
      organizationId?: string;
      notes?: string;
    },
    workspaceId = "default",
  ): CrmContact {
    const contact = this.contacts.find(
      (c) => c.id === id && c.workspaceId === workspaceId && !c.archived,
    );
    if (!contact) throw new CrmError("Contato não encontrado", 404);
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new CrmError("Nome do contato é obrigatório");
      contact.name = name;
    }
    if (input.email !== undefined) contact.email = input.email.trim();
    if (input.phone !== undefined) contact.phone = input.phone.trim();
    if (input.roleTitle !== undefined)
      contact.roleTitle = input.roleTitle.trim();
    if (input.organizationId !== undefined)
      contact.organizationId = input.organizationId || undefined;
    if (input.notes !== undefined) contact.notes = input.notes.trim();
    return contact;
  }

  archiveContact(id: string, workspaceId = "default"): CrmContact {
    const contact = this.contacts.find(
      (c) => c.id === id && c.workspaceId === workspaceId,
    );
    if (!contact) throw new CrmError("Contato não encontrado", 404);
    contact.archived = true;
    return contact;
  }

  listRelationships(
    workspaceId = "default",
    filters?: { eventEditionId?: string; role?: RelationshipRole },
  ): CrmRelationship[] {
    return this.relationships.filter(
      (r) =>
        r.workspaceId === workspaceId &&
        !r.archived &&
        (!filters?.eventEditionId ||
          r.eventEditionId === filters.eventEditionId) &&
        (!filters?.role || r.role === filters.role),
    );
  }

  createRelationship(
    input: {
      contactId: string;
      eventEditionId: string;
      role: RelationshipRole;
      stage: string;
      owner: string;
      nextStep?: string;
      dueDate?: string;
    },
    workspaceId = "default",
  ): CrmRelationship {
    const rel: CrmRelationship = {
      id: `rel-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      contactId: input.contactId,
      eventEditionId: input.eventEditionId,
      role: input.role,
      stage: input.stage.trim() || "Inicial",
      owner: input.owner.trim() || "Organização",
      nextStep: input.nextStep?.trim(),
      dueDate: input.dueDate,
      archived: false,
      createdAt: Date.now(),
    };
    this.relationships.push(rel);
    return rel;
  }

  listSponsorships(
    workspaceId = "default",
    eventEditionId?: string,
  ): CrmSponsorship[] {
    return this.sponsorships.filter(
      (s) =>
        s.workspaceId === workspaceId &&
        (!eventEditionId || s.eventEditionId === eventEditionId),
    );
  }

  createSponsorship(
    input: {
      organizationId: string;
      eventEditionId: string;
      primaryContactId?: string;
      owner: string;
      tier?: string;
      type: SponsorshipType;
      proposedAmount: number;
      confirmedAmount?: number;
      currency?: string;
      inKindDescription?: string;
      nextAction?: string;
    },
    workspaceId = "default",
  ): CrmSponsorship {
    const sp: CrmSponsorship = {
      id: `sp-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      organizationId: input.organizationId,
      eventEditionId: input.eventEditionId,
      primaryContactId: input.primaryContactId,
      owner: input.owner.trim() || "Equipe",
      tier: input.tier?.trim(),
      type: input.type,
      proposedAmount: input.proposedAmount,
      confirmedAmount: input.confirmedAmount || 0,
      currency: input.currency || "BRL",
      inKindDescription: input.inKindDescription?.trim(),
      stage: "prospecting",
      nextAction: input.nextAction?.trim(),
      deliverables: [],
      history: [
        {
          at: Date.now(),
          actor: input.owner.trim() || "Equipe",
          message: "Oportunidade criada em Prospecção",
        },
      ],
      createdAt: Date.now(),
    };
    this.sponsorships.push(sp);
    return sp;
  }

  updateSponsorshipStage(
    id: string,
    input: {
      stage: SponsorshipStage;
      actor: string;
      confirmedAmount?: number;
      lostReason?: string;
    },
    workspaceId = "default",
  ): CrmSponsorship {
    const sp = this.sponsorships.find(
      (s) => s.id === id && s.workspaceId === workspaceId,
    );
    if (!sp) throw new CrmError("Oportunidade não encontrada", 404);
    sp.stage = input.stage;
    if (input.confirmedAmount !== undefined) {
      sp.confirmedAmount = input.confirmedAmount;
    }
    if (input.lostReason !== undefined) {
      sp.lostReason = input.lostReason.trim();
    }
    sp.history.push({
      at: Date.now(),
      actor: input.actor || "Equipe",
      message: `Etapa alterada para ${input.stage}`,
    });
    return sp;
  }

  addDeliverable(
    sponsorshipId: string,
    input: { description: string; owner: string; dueDate?: string },
    workspaceId = "default",
  ): CrmSponsorship {
    const sp = this.sponsorships.find(
      (s) => s.id === sponsorshipId && s.workspaceId === workspaceId,
    );
    if (!sp) throw new CrmError("Oportunidade não encontrada", 404);
    const del: CrmDeliverable = {
      id: `del-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      description: input.description.trim(),
      owner: input.owner.trim() || sp.owner,
      dueDate: input.dueDate,
      status: "pending",
    };
    sp.deliverables.push(del);
    return sp;
  }

  toggleDeliverable(
    sponsorshipId: string,
    deliverableId: string,
    status: CrmDeliverable["status"],
    workspaceId = "default",
  ): CrmSponsorship {
    const sp = this.sponsorships.find(
      (s) => s.id === sponsorshipId && s.workspaceId === workspaceId,
    );
    if (!sp) throw new CrmError("Oportunidade não encontrada", 404);
    const del = sp.deliverables.find((d) => d.id === deliverableId);
    if (!del) throw new CrmError("Contrapartida não encontrada", 404);
    del.status = status;
    return sp;
  }

  listActivities(
    workspaceId = "default",
    filters?: {
      owner?: string;
      eventEditionId?: string;
      status?: ActivityStatus;
    },
  ): CrmActivity[] {
    return this.activities.filter(
      (a) =>
        a.workspaceId === workspaceId &&
        (!filters?.owner || a.owner === filters.owner) &&
        (!filters?.eventEditionId ||
          a.eventEditionId === filters.eventEditionId) &&
        (!filters?.status || a.status === filters.status),
    );
  }

  createActivity(
    input: {
      type: ActivityType;
      status?: ActivityStatus;
      subject: string;
      outcome?: string;
      owner: string;
      dueDate?: string;
      eventEditionId?: string;
      contactId?: string;
      organizationId?: string;
      sponsorshipId?: string;
    },
    workspaceId = "default",
  ): CrmActivity {
    const act: CrmActivity = {
      id: `act-${globalThis.crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      type: input.type,
      status: input.status || (input.type === "task" ? "pending" : "logged"),
      subject: input.subject.trim(),
      outcome: input.outcome?.trim(),
      owner: input.owner.trim() || "Equipe",
      dueDate: input.dueDate,
      eventEditionId: input.eventEditionId,
      contactId: input.contactId,
      organizationId: input.organizationId,
      sponsorshipId: input.sponsorshipId,
      createdAt: Date.now(),
    };
    this.activities.push(act);
    return act;
  }

  completeActivityWithFollowUp(
    id: string,
    input: {
      outcome: string;
      nextSubject?: string;
      nextDueDate?: string;
      owner: string;
    },
    workspaceId = "default",
  ): { completed: CrmActivity; followUp?: CrmActivity } {
    const act = this.activities.find(
      (a) => a.id === id && a.workspaceId === workspaceId,
    );
    if (!act) throw new CrmError("Atividade não encontrada", 404);
    act.status = "completed";
    act.outcome = input.outcome.trim();

    let followUp: CrmActivity | undefined;
    if (input.nextSubject?.trim()) {
      followUp = this.createActivity(
        {
          type: "task",
          status: "pending",
          subject: input.nextSubject.trim(),
          owner: input.owner || act.owner,
          dueDate: input.nextDueDate,
          eventEditionId: act.eventEditionId,
          contactId: act.contactId,
          organizationId: act.organizationId,
          sponsorshipId: act.sponsorshipId,
        },
        workspaceId,
      );
    }
    return { completed: act, followUp };
  }

  updateActivity(
    id: string,
    input: {
      subject?: string;
      owner?: string;
      dueDate?: string;
      status?: ActivityStatus;
      outcome?: string;
    },
    workspaceId = "default",
  ): CrmActivity {
    const act = this.activities.find(
      (a) => a.id === id && a.workspaceId === workspaceId,
    );
    if (!act) throw new CrmError("Atividade não encontrada", 404);
    if (input.subject !== undefined) {
      const subject = input.subject.trim();
      if (!subject) throw new CrmError("Assunto é obrigatório");
      act.subject = subject;
    }
    if (input.owner !== undefined) act.owner = input.owner.trim() || act.owner;
    if (input.dueDate !== undefined) act.dueDate = input.dueDate || undefined;
    if (input.status !== undefined) act.status = input.status;
    if (input.outcome !== undefined) act.outcome = input.outcome.trim();
    return act;
  }

  listPendingDeliverables(workspaceId = "default", eventEditionId?: string) {
    const sps = this.listSponsorships(workspaceId, eventEditionId).filter(
      (s) => s.stage !== "closed_lost",
    );
    const items: Array<{
      sponsorshipId: string;
      organizationId: string;
      organizationName: string;
      eventEditionId: string;
      stage: SponsorshipStage;
      tier?: string;
      deliverable: CrmDeliverable;
    }> = [];
    for (const sp of sps) {
      const org = this.organizations.find((o) => o.id === sp.organizationId);
      for (const d of sp.deliverables) {
        if (d.status !== "completed") {
          items.push({
            sponsorshipId: sp.id,
            organizationId: sp.organizationId,
            organizationName: org?.name || "Organização",
            eventEditionId: sp.eventEditionId,
            stage: sp.stage,
            tier: sp.tier,
            deliverable: d,
          });
        }
      }
    }
    return items;
  }

  importContactsCsv(
    csvText: string,
    dryRun = true,
    workspaceId = "default",
  ): {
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
  } {
    const lines = csvText
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      return {
        totalRows: 0,
        newRows: [],
        duplicates: [],
        errors: [],
        createdCount: 0,
      };
    }
    const separator = lines[0]!.includes(";") ? ";" : ",";
    const parseLine = (line: string) =>
      line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, ""));

    const headers = parseLine(lines[0]!).map((h) => normalizeSearchText(h));
    const hasHeader = headers.some(
      (h) => h.includes("nome") || h.includes("name") || h.includes("email"),
    );
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const idxName = hasHeader
      ? headers.findIndex((h) => h === "nome" || h === "name")
      : 0;
    const idxEmail = hasHeader
      ? headers.findIndex((h) => h === "email" || h === "e-mail")
      : 1;
    const idxPhone = hasHeader
      ? headers.findIndex(
          (h) => h === "telefone" || h === "phone" || h === "whatsapp",
        )
      : 2;
    const idxRole = hasHeader
      ? headers.findIndex(
          (h) => h === "cargo" || h === "role" || h === "roletitle",
        )
      : 3;
    const idxOrg = hasHeader
      ? headers.findIndex(
          (h) => h.includes("organiz") || h === "empresa" || h === "company",
        )
      : 4;

    const newRows: Array<{
      row: number;
      name: string;
      email?: string;
      phone?: string;
      roleTitle?: string;
      organizationName?: string;
    }> = [];
    const duplicates: Array<{
      row: number;
      name: string;
      email?: string;
      reason: string;
    }> = [];
    const errors: Array<{ row: number; message: string }> = [];
    let createdCount = 0;
    const seenKeys = new Set<string>();

    dataLines.forEach((line, i) => {
      const rowNum = hasHeader ? i + 2 : i + 1;
      const cols = parseLine(line);
      const name = (idxName >= 0 ? cols[idxName] : cols[0])?.trim() || "";
      const email =
        (idxEmail >= 0 ? cols[idxEmail] : cols[1])?.trim() || undefined;
      const phone =
        (idxPhone >= 0 ? cols[idxPhone] : cols[2])?.trim() || undefined;
      const roleTitle =
        (idxRole >= 0 ? cols[idxRole] : cols[3])?.trim() || undefined;
      const organizationName =
        (idxOrg >= 0 ? cols[idxOrg] : cols[4])?.trim() || undefined;

      if (!name) {
        errors.push({ row: rowNum, message: "Nome vazio" });
        return;
      }
      const key = `${normalizeSearchText(name)}|${email ? normalizeSearchText(email) : ""}`;
      if (seenKeys.has(key)) {
        duplicates.push({
          row: rowNum,
          name,
          email,
          reason: "Duplicado no próprio CSV",
        });
        return;
      }
      seenKeys.add(key);

      const existingDups = this.findDuplicateContacts(
        { name, email },
        workspaceId,
      );
      if (existingDups.length > 0) {
        duplicates.push({
          row: rowNum,
          name,
          email,
          reason: `Já existe contato (${existingDups[0]!.name})`,
        });
        return;
      }

      newRows.push({
        row: rowNum,
        name,
        email,
        phone,
        roleTitle,
        organizationName,
      });
      if (!dryRun) {
        let organizationId: string | undefined;
        if (organizationName) {
          const existingOrg = this.organizations.find(
            (o) =>
              o.workspaceId === workspaceId &&
              !o.archived &&
              normalizeSearchText(o.name) ===
                normalizeSearchText(organizationName),
          );
          organizationId = existingOrg
            ? existingOrg.id
            : this.createOrganization({ name: organizationName }, workspaceId)
                .id;
        }
        this.createContact(
          { name, email, phone, roleTitle, organizationId },
          workspaceId,
        );
        createdCount++;
      }
    });

    return {
      totalRows: dataLines.length,
      newRows,
      duplicates,
      errors,
      createdCount,
    };
  }

  exportContactsCsv(workspaceId = "default", query?: string): string {
    const rows = this.listContacts(workspaceId, query);
    const escapeCsv = (val?: string) => {
      const v = val ?? "";
      if (v.includes(",") || v.includes('"') || v.includes("\n")) {
        return `"${v.replace(/"/g, '""')}"`;
      }
      return v;
    };
    const header = "nome,email,telefone,cargo,organizacao";
    const lines = rows.map((c) => {
      const org = c.organizationId
        ? this.organizations.find((o) => o.id === c.organizationId)?.name
        : "";
      return [c.name, c.email, c.phone, c.roleTitle, org]
        .map(escapeCsv)
        .join(",");
    });
    return [header, ...lines].join("\n");
  }

  getReports(workspaceId = "default", eventEditionId?: string) {
    const sps = this.listSponsorships(workspaceId, eventEditionId);
    const byStage: Record<string, number> = {};
    const totalsByCurrency: Record<
      string,
      { proposed: number; proposedOpen: number; confirmed: number }
    > = {};
    let pendingDeliverables = 0;
    let openOpportunities = 0;
    let confirmedOpportunities = 0;
    let lostOpportunities = 0;
    let opportunitiesWithoutNextAction = 0;

    for (const sp of sps) {
      byStage[sp.stage] = (byStage[sp.stage] || 0) + 1;
      if (!totalsByCurrency[sp.currency]) {
        totalsByCurrency[sp.currency] = {
          proposed: 0,
          proposedOpen: 0,
          confirmed: 0,
        };
      }
      if (sp.stage === "confirmed") {
        confirmedOpportunities++;
        totalsByCurrency[sp.currency]!.confirmed += sp.confirmedAmount;
        totalsByCurrency[sp.currency]!.proposed += sp.proposedAmount;
      } else if (sp.stage === "closed_lost") {
        lostOpportunities++;
        // Encerradas sem acordo ficam fora do valor em negociação e confirmado
      } else {
        openOpportunities++;
        totalsByCurrency[sp.currency]!.proposed += sp.proposedAmount;
        totalsByCurrency[sp.currency]!.proposedOpen += sp.proposedAmount;
        if (!sp.nextAction?.trim()) {
          opportunitiesWithoutNextAction++;
        }
      }
      pendingDeliverables += sp.deliverables.filter(
        (d) => d.status !== "completed",
      ).length;
    }

    const pendingActivities = this.listActivities(workspaceId, {
      eventEditionId,
      status: "pending",
    }).length;

    return {
      totalOpportunities: sps.length,
      openOpportunities,
      confirmedOpportunities,
      lostOpportunities,
      opportunitiesWithoutNextAction,
      byStage,
      totalsByCurrency,
      pendingDeliverables,
      pendingActivities,
    };
  }
}
