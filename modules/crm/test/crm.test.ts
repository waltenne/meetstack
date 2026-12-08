import { describe, it, expect } from "vitest";
import { CrmService } from "../src/application/crm-service.js";

describe("CrmService", () => {
  it("runs full sponsorship flow, deliverables, multi-edition reuse, and reports", () => {
    const crm = new CrmService();
    const ev2026 = crm.createEvent({ eventName: "DevConf", edition: "2026" });
    const ev2027 = crm.createEvent({ eventName: "DevConf", edition: "2027" });
    const org = crm.createOrganization({ name: "Acme Cloud" });
    const c1 = crm.createContact({
      name: "Maria Silva",
      email: "maria@acme.dev",
      organizationId: org.id,
    });
    const c2 = crm.createContact({
      name: "João Souza",
      organizationId: org.id,
    });

    const sp = crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: ev2026.id,
      primaryContactId: c1.id,
      owner: "CEO",
      tier: "Ouro",
      type: "financial",
      proposedAmount: 15000,
      currency: "BRL",
    });

    crm.updateSponsorshipStage(sp.id, {
      stage: "confirmed",
      actor: "CEO",
      confirmedAmount: 15000,
    });
    crm.addDeliverable(sp.id, {
      description: "Envio da marca em vetor",
      owner: "CEO",
    });
    crm.addDeliverable(sp.id, {
      description: "Publicação nas redes sociais",
      owner: "CEO",
    });

    const report2026 = crm.getReports("default", ev2026.id);
    expect(report2026.totalOpportunities).toBe(1);
    expect(report2026.totalsByCurrency.BRL?.confirmed).toBe(15000);
    expect(report2026.pendingDeliverables).toBe(2);

    // Multi-edition reuse
    const sp2027 = crm.createSponsorship({
      organizationId: org.id,
      eventEditionId: ev2027.id,
      primaryContactId: c2.id,
      owner: "CEO",
      type: "mixed",
      proposedAmount: 20000,
      currency: "BRL",
    });
    expect(sp2027.stage).toBe("prospecting");
    expect(crm.getReports("default", ev2026.id).totalOpportunities).toBe(1);
  });

  it("supports simultaneous roles for the same contact and activity follow-up", () => {
    const crm = new CrmService();
    const ev2026 = crm.createEvent({ eventName: "DevConf", edition: "2026" });
    const contact = crm.createContact({ name: "Ana Dev" });

    crm.createRelationship({
      contactId: contact.id,
      eventEditionId: ev2026.id,
      role: "speaker",
      stage: "Convidada",
      owner: "Equipe",
    });
    crm.createRelationship({
      contactId: contact.id,
      eventEditionId: ev2026.id,
      role: "partner",
      stage: "Proposta enviada",
      owner: "Equipe",
    });

    const rels = crm.listRelationships("default", {
      eventEditionId: ev2026.id,
    });
    expect(rels).toHaveLength(2);

    const task = crm.createActivity({
      type: "task",
      subject: "Apresentar proposta",
      owner: "CEO",
      contactId: contact.id,
      eventEditionId: ev2026.id,
    });
    const res = crm.completeActivityWithFollowUp(task.id, {
      outcome: "Proposta apresentada",
      nextSubject: "Retornar na sexta-feira",
      owner: "CEO",
    });
    expect(res.completed.status).toBe("completed");
    expect(res.followUp?.status).toBe("pending");
  });

  it("supports contact/org updates, archive guard, activity reschedule, deliverables list, CSV import/export, and workspace isolation", () => {
    const crm = new CrmService();
    const org = crm.createOrganization({ name: "CloudBR" }, "ws-a");
    const c1 = crm.createContact(
      {
        name: "Carlos Lima",
        email: "carlos@cloudbr.com",
        organizationId: org.id,
      },
      "ws-a",
    );
    const updated = crm.updateContact(
      c1.id,
      { phone: "(62) 99999-1111", roleTitle: "Head de Parcerias" },
      "ws-a",
    );
    expect(updated.phone).toBe("(62) 99999-1111");

    const sp = crm.createSponsorship(
      {
        organizationId: org.id,
        eventEditionId: "ev-porteraday-2026",
        owner: "CEO",
        type: "financial",
        proposedAmount: 5000,
      },
      "ws-a",
    );
    expect(() => crm.archiveOrganization(org.id, "ws-a")).toThrow();

    crm.updateSponsorshipStage(
      sp.id,
      { stage: "confirmed", actor: "CEO", confirmedAmount: 5000 },
      "ws-a",
    );
    crm.addDeliverable(
      sp.id,
      {
        description: "Logo no palco",
        owner: "CEO",
        dueDate: "2026-11-30",
      },
      "ws-a",
    );
    const pending = crm.listPendingDeliverables("ws-a");
    expect(pending).toHaveLength(1);
    expect(pending[0]?.organizationName).toBe("CloudBR");

    const act = crm.createActivity(
      {
        type: "task",
        subject: "Ligar",
        owner: "Equipe",
        dueDate: "2026-11-25",
      },
      "ws-a",
    );
    const resched = crm.updateActivity(
      act.id,
      { dueDate: "2026-12-01" },
      "ws-a",
    );
    expect(resched.dueDate).toBe("2026-12-01");

    const csv = [
      "nome,email,telefone,cargo,organizacao",
      "Carlos Lima,carlos@cloudbr.com,(62) 99999-1111,Head,CloudBR",
      "Julia Mendes,julia@tech.io,(62) 98888-2222,CTO,TechIO",
    ].join("\n");
    const preview = crm.importContactsCsv(csv, true, "ws-a");
    expect(preview.duplicates).toHaveLength(1);
    expect(preview.newRows).toHaveLength(1);
    expect(preview.createdCount).toBe(0);

    const committed = crm.importContactsCsv(csv, false, "ws-a");
    expect(committed.createdCount).toBe(1);

    const exported = crm.exportContactsCsv("ws-a");
    expect(exported).toContain("Julia Mendes");
    expect(crm.listContacts("ws-b")).toHaveLength(0);
  });
});
