import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { CrmError, CrmService } from "@meetstack/module-crm/server";

export function registerCrmRoutes(app: FastifyInstance, service: CrmService) {
  app.setErrorHandler((error: unknown, _req, reply) => {
    const err = error as any;
    if (err instanceof CrmError || err?.name === "CrmError") {
      return reply.code(err.statusCode || 400).send({ message: err.message });
    }
    if (error instanceof z.ZodError) {
      return reply.code(400).send({
        message: error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
    }
    return reply.code(500).send({ message: "Erro interno no CRM" });
  });

  const getWs = (req: { headers: Record<string, unknown> }) => {
    const h = req.headers["x-workspace-id"];
    return typeof h === "string" && h.trim() ? h.trim() : "default";
  };

  app.get("/api/crm/events", async (req) => service.listEvents(getWs(req)));
  app.post("/api/crm/events", async (req, reply) => {
    const body = z
      .object({
        eventName: z.string().trim().min(1),
        edition: z.string().trim().min(1),
      })
      .parse(req.body);
    return reply.code(201).send(service.createEvent(body, getWs(req)));
  });
  app.delete("/api/crm/events/:id", async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    service.deleteEvent(id, getWs(req));
    return reply.code(204).send();
  });

  app.get("/api/crm/organizations", async (req) =>
    service.listOrganizations(getWs(req)),
  );
  app.post("/api/crm/organizations", async (req, reply) => {
    const body = z
      .object({
        name: z.string().trim().min(1),
        website: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.createOrganization(body, getWs(req)));
  });
  app.patch("/api/crm/organizations/:id", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        name: z.string().trim().min(1).optional(),
        website: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);
    return service.updateOrganization(id, body, getWs(req));
  });
  app.post("/api/crm/organizations/:id/archive", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    return service.archiveOrganization(id, getWs(req));
  });

  app.get("/api/crm/contacts", async (req) => {
    const { q } = z.object({ q: z.string().optional() }).parse(req.query);
    return service.listContacts(getWs(req), q);
  });
  app.post("/api/crm/contacts/duplicates", async (req) => {
    const body = z
      .object({ name: z.string().trim().min(1), email: z.string().optional() })
      .parse(req.body);
    return service.findDuplicateContacts(body, getWs(req));
  });
  app.post("/api/crm/contacts", async (req, reply) => {
    const body = z
      .object({
        name: z.string().trim().min(1),
        email: z.string().optional(),
        phone: z.string().optional(),
        roleTitle: z.string().optional(),
        organizationId: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.createContact(body, getWs(req)));
  });
  app.patch("/api/crm/contacts/:id", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        name: z.string().trim().min(1).optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
        roleTitle: z.string().optional(),
        organizationId: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);
    return service.updateContact(id, body, getWs(req));
  });
  app.post("/api/crm/contacts/:id/archive", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    return service.archiveContact(id, getWs(req));
  });
  app.post("/api/crm/contacts/import-csv", async (req) => {
    const body = z
      .object({ csv: z.string().min(1), dryRun: z.boolean().optional() })
      .parse(req.body);
    return service.importContactsCsv(body.csv, body.dryRun ?? true, getWs(req));
  });
  app.get("/api/crm/contacts/export-csv", async (req, reply) => {
    const { q } = z.object({ q: z.string().optional() }).parse(req.query);
    const csv = service.exportContactsCsv(getWs(req), q);
    return reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", 'attachment; filename="crm-contatos.csv"')
      .send(csv);
  });

  app.get("/api/crm/relationships", async (req) => {
    const { eventEditionId } = z
      .object({ eventEditionId: z.string().optional() })
      .parse(req.query);
    return service.listRelationships("default", { eventEditionId });
  });
  app.post("/api/crm/relationships", async (req, reply) => {
    const body = z
      .object({
        contactId: z.string().min(1),
        eventEditionId: z.string().min(1),
        role: z.enum(["sponsor", "speaker", "partner", "participant"]),
        stage: z.string().min(1),
        owner: z.string().min(1),
        nextStep: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.createRelationship(body));
  });

  app.get("/api/crm/sponsorships", async (req) => {
    const { eventEditionId } = z
      .object({ eventEditionId: z.string().optional() })
      .parse(req.query);
    return service.listSponsorships("default", eventEditionId);
  });
  app.post("/api/crm/sponsorships", async (req, reply) => {
    const body = z
      .object({
        organizationId: z.string().min(1),
        eventEditionId: z.string().min(1),
        owner: z.string().min(1),
        tier: z.string().optional(),
        type: z.enum(["financial", "in_kind", "mixed"]),
        proposedAmount: z.number().min(0),
        currency: z.string().optional(),
        nextAction: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.createSponsorship(body));
  });

  app.post("/api/crm/sponsorships/:id/stage", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        stage: z.enum([
          "prospecting",
          "contact_initiated",
          "proposal_sent",
          "negotiation",
          "confirmed",
          "closed_lost",
        ]),
        actor: z.string().min(1),
        confirmedAmount: z.number().optional(),
        lostReason: z.string().optional(),
      })
      .parse(req.body);
    return service.updateSponsorshipStage(id, body, getWs(req));
  });

  app.get("/api/crm/deliverables", async (req) => {
    const { eventEditionId } = z
      .object({ eventEditionId: z.string().optional() })
      .parse(req.query);
    return service.listPendingDeliverables(getWs(req), eventEditionId);
  });

  app.get("/api/crm/activities", async (req) => {
    const { eventEditionId } = z
      .object({ eventEditionId: z.string().optional() })
      .parse(req.query);
    return service.listActivities(getWs(req), { eventEditionId });
  });
  app.post("/api/crm/activities", async (req, reply) => {
    const body = z
      .object({
        type: z.enum(["meeting", "call", "chat", "email", "note", "task"]),
        status: z
          .enum(["pending", "completed", "logged", "canceled"])
          .optional(),
        subject: z.string().min(1),
        outcome: z.string().optional(),
        owner: z.string().min(1),
        dueDate: z.string().optional(),
        eventEditionId: z.string().optional(),
        contactId: z.string().optional(),
        organizationId: z.string().optional(),
        sponsorshipId: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.createActivity(body, getWs(req)));
  });
  app.patch("/api/crm/activities/:id", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        subject: z.string().trim().min(1).optional(),
        owner: z.string().optional(),
        dueDate: z.string().optional(),
        status: z
          .enum(["pending", "completed", "logged", "canceled"])
          .optional(),
        outcome: z.string().optional(),
      })
      .parse(req.body);
    return service.updateActivity(id, body, getWs(req));
  });

  app.post("/api/crm/sponsorships/:id/deliverables", async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        description: z.string().trim().min(1),
        owner: z.string().trim().min(1),
        dueDate: z.string().optional(),
      })
      .parse(req.body);
    return reply.code(201).send(service.addDeliverable(id, body));
  });

  app.post(
    "/api/crm/sponsorships/:id/deliverables/:deliverableId",
    async (req) => {
      const { id, deliverableId } = z
        .object({ id: z.string(), deliverableId: z.string() })
        .parse(req.params);
      const { status } = z
        .object({ status: z.enum(["pending", "in_progress", "completed"]) })
        .parse(req.body);
      return service.toggleDeliverable(id, deliverableId, status);
    },
  );

  app.post("/api/crm/activities/:id/complete", async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const body = z
      .object({
        outcome: z.string().trim().min(1),
        nextSubject: z.string().optional(),
        nextDueDate: z.string().optional(),
        owner: z.string().trim().min(1),
      })
      .parse(req.body);
    return service.completeActivityWithFollowUp(id, body);
  });

  app.get("/api/crm/reports", async (req) => {
    const { eventEditionId } = z
      .object({ eventEditionId: z.string().optional() })
      .parse(req.query);
    return service.getReports("default", eventEditionId);
  });
}
