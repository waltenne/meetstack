import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDatabase,
  EventConflictError,
  EventNotFoundError,
  EventService,
  EventValidationError,
  InMemoryEventRepository,
  PostgresEventRepository,
  type EventRepository,
} from "../src/server.js";

function uniqueSlug(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString("hex")}`;
}

function registerEventRepositoryContractSuite(
  label: string,
  createRepo: () => EventRepository,
) {
  describe(`Wave 7 PR 1 — Event Core Contract (${label})`, () => {
    it("creates an event with auto-provisioned main-stage channel and rejects duplicate or invalid slugs", async () => {
      const service = new EventService(createRepo());
      const slug = uniqueSlug("devopsdays");

      const { event, defaultChannel } = await service.createEvent({
        slug,
        name: "DevOpsDays Goiânia 2027",
        description: "Comunidade DevOps em Goiânia",
      });

      expect(event.status).toBe("draft");
      expect(defaultChannel.eventId).toBe(event.id);
      expect(defaultChannel.slug).toBe("main-stage");
      expect(defaultChannel.isDefault).toBe(true);
      expect(defaultChannel.revision).toBe(0);

      await expect(
        service.createEvent({ slug, name: "Duplicate Slug" }),
      ).rejects.toThrow(EventConflictError);

      await expect(
        service.createEvent({ slug: "INVALID SLUG!", name: "Bad Slug" }),
      ).rejects.toThrow();
    });

    it("enforces lifecycle state transitions, date validation, and event updates", async () => {
      const service = new EventService(createRepo());

      await expect(
        service.createEvent({
          slug: uniqueSlug("bad-dates"),
          name: "Invalid Dates",
          startsAt: "2027-06-10T12:00:00.000Z",
          endsAt: "2027-06-10T10:00:00.000Z",
        }),
      ).rejects.toThrow(EventValidationError);

      const { event } = await service.createEvent({
        slug: uniqueSlug("portera-day"),
        name: "Portera Day 2027",
      });

      const scheduled = await service.updateEvent(event.id, {
        name: "Portera Day 2027 — Goiânia",
        status: "scheduled",
        startsAt: "2027-08-10T09:00:00.000Z",
        endsAt: "2027-08-10T18:00:00.000Z",
      });
      expect(scheduled.status).toBe("scheduled");
      expect(scheduled.name).toBe("Portera Day 2027 — Goiânia");

      const live = await service.updateEvent(event.id, { status: "live" });
      expect(live.status).toBe("live");

      await expect(
        service.updateEvent(event.id, { status: "draft" }),
      ).rejects.toThrow(EventConflictError);

      const ended = await service.updateEvent(event.id, { status: "ended" });
      expect(ended.status).toBe("ended");

      const archived = await service.updateEvent(event.id, {
        status: "archived",
      });
      expect(archived.status).toBe("archived");

      // Terminal immutable state: blocks status transitions, metadata updates, channel creation, and unbinding
      await expect(
        service.updateEvent(event.id, { status: "live" }),
      ).rejects.toThrow(EventConflictError);
      await expect(
        service.updateEvent(event.id, { name: "Mutated After Archive" }),
      ).rejects.toThrow(EventConflictError);
      await expect(
        service.createChannel(event.id, { slug: "late-track", name: "Late" }),
      ).rejects.toThrow(EventConflictError);
      await expect(
        service.unbindSession(event.id, "00000000-0000-4000-8000-000000000001"),
      ).rejects.toThrow(EventConflictError);
    });

    it("isolates channels and session bindings across events and rejects duplicates or wrong-channel bindings", async () => {
      const service = new EventService(createRepo());
      const evA = await service.createEvent({
        slug: uniqueSlug("event-a"),
        name: "Event A",
        status: "live",
      });
      const evB = await service.createEvent({
        slug: uniqueSlug("event-b"),
        name: "Event B",
        status: "live",
      });

      const trackCyber = await service.createChannel(evA.event.id, {
        slug: "track-cyber",
        name: "Track Cyber",
      });

      await expect(
        service.createChannel(evA.event.id, {
          slug: "track-cyber",
          name: "Duplicate Track",
        }),
      ).rejects.toThrow(EventConflictError);

      await expect(
        service.createChannel(evA.event.id, {
          slug: "second-default",
          name: "Second Default",
          isDefault: true,
        }),
      ).rejects.toThrow(EventConflictError);

      const bindingA = await service.bindSession(evA.event.id, {
        channelId: evA.defaultChannel.id,
        moduleType: "live-quiz",
        sessionCode: "QUIZ01",
        title: "Quiz A",
        isPublic: true,
      });

      // Duplicate binding on same channel rejected
      await expect(
        service.bindSession(evA.event.id, {
          channelId: evA.defaultChannel.id,
          moduleType: "live-quiz",
          sessionCode: "QUIZ01",
          title: "Quiz A Dup",
          isPublic: true,
        }),
      ).rejects.toThrow(EventConflictError);

      // Cross-event channel binding rejected
      await expect(
        service.bindSession(evB.event.id, {
          channelId: evA.defaultChannel.id,
          moduleType: "word-cloud",
          sessionCode: "WC01",
          title: "Cross Event",
          isPublic: true,
        }),
      ).rejects.toThrow(EventNotFoundError);

      // Activating binding from main-stage on track-cyber rejected
      await expect(
        service.setActiveActivity({
          eventId: evA.event.id,
          channelId: trackCyber.id,
          bindingId: bindingA.id,
        }),
      ).rejects.toThrow(EventNotFoundError);

      // Unbind clears active binding cleanly
      await service.setActiveActivity({
        eventId: evA.event.id,
        channelId: evA.defaultChannel.id,
        bindingId: bindingA.id,
      });
      await service.unbindSession(evA.event.id, bindingA.id);
      const channelsAfter = await service.listChannels(evA.event.id);
      const mainAfter = channelsAfter.find(
        (c) => c.id === evA.defaultChannel.id,
      );
      expect(mainAfter?.activeBindingId).toBeNull();
    });

    it("enforces optimistic concurrency under parallel updates on channel.revision with zero lost updates", async () => {
      const service = new EventService(createRepo());
      const { event, defaultChannel } = await service.createEvent({
        slug: uniqueSlug("concurrency"),
        name: "Concurrent Ops Event",
        status: "live",
      });

      const b1 = await service.bindSession(event.id, {
        channelId: defaultChannel.id,
        moduleType: "live-presentations",
        sessionCode: "PRES1",
        title: "Keynote 1",
        isPublic: true,
      });
      const b2 = await service.bindSession(event.id, {
        channelId: defaultChannel.id,
        moduleType: "live-quiz",
        sessionCode: "QUIZ2",
        title: "Quiz 2",
        isPublic: true,
      });

      const results = await Promise.allSettled([
        service.setActiveActivity({
          eventId: event.id,
          channelId: defaultChannel.id,
          bindingId: b1.id,
          expectedRevision: 0,
        }),
        service.setActiveActivity({
          eventId: event.id,
          channelId: defaultChannel.id,
          bindingId: b2.id,
          expectedRevision: 0,
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
        EventConflictError,
      );

      const winner = (
        fulfilled[0] as PromiseFulfilledResult<typeof defaultChannel>
      ).value;
      expect(winner.revision).toBe(1);
      expect([b1.id, b2.id]).toContain(winner.activeBindingId);
    });

    it("projects only public data, blocks private activities, and hides draft/archived/ended active sessions", async () => {
      const service = new EventService(createRepo());
      const { event, defaultChannel } = await service.createEvent({
        slug: uniqueSlug("public-proj"),
        name: "Amarrando a Portera",
        status: "live",
      });

      const privateBinding = await service.bindSession(event.id, {
        channelId: defaultChannel.id,
        moduleType: "live-presentations",
        sessionCode: "PRIV01",
        title: "Rehearsal Interno",
        isPublic: false,
      });

      await expect(
        service.setActiveActivity({
          eventId: event.id,
          channelId: defaultChannel.id,
          bindingId: privateBinding.id,
        }),
      ).rejects.toThrow(EventConflictError);

      const publicBinding = await service.bindSession(event.id, {
        channelId: defaultChannel.id,
        moduleType: "mascot-racer",
        sessionCode: "RACE99",
        title: "Corrida Final",
        isPublic: true,
      });
      await service.setActiveActivity({
        eventId: event.id,
        channelId: defaultChannel.id,
        bindingId: publicBinding.id,
      });

      const liveProj = await service.getPublicProjectionBySlug(event.slug);
      expect(liveProj.channels[0]?.activeActivity).toEqual({
        bindingId: publicBinding.id,
        moduleType: "mascot-racer",
        sessionCode: "RACE99",
        title: "Corrida Final",
      });
      expect(JSON.stringify(liveProj)).not.toMatch(/hostToken|remoteToken/);

      // Ended event still resolves publicly but has null activeActivity and rejects new activation
      await service.updateEvent(event.id, { status: "ended" });
      const endedProj = await service.getPublicProjectionBySlug(event.slug);
      expect(endedProj.status).toBe("ended");
      expect(endedProj.channels[0]?.activeActivity).toBeNull();
      await expect(
        service.setActiveActivity({
          eventId: event.id,
          channelId: defaultChannel.id,
          bindingId: publicBinding.id,
        }),
      ).rejects.toThrow(EventConflictError);

      // Draft event is hidden
      const { event: draftEv } = await service.createEvent({
        slug: uniqueSlug("draft-hidden"),
        name: "Draft Hidden",
      });
      await expect(
        service.getPublicProjectionBySlug(draftEv.slug),
      ).rejects.toThrow(EventNotFoundError);
    });
  });
}

// 1. Always execute against InMemoryEventRepository
registerEventRepositoryContractSuite(
  "InMemoryEventRepository",
  () => new InMemoryEventRepository(),
);

// 2. Execute identical contract suite against real PostgreSQL 16 when MEETSTACK_TEST_DATABASE_URL is configured
const pgUrl = process.env.MEETSTACK_TEST_DATABASE_URL;
describe.skipIf(!pgUrl)("PostgresEventRepository real integration", () => {
  let database: ReturnType<typeof createDatabase>;

  beforeAll(() => {
    database = createDatabase({ connectionString: pgUrl! });
  });

  afterAll(async () => {
    await database.close();
  });

  registerEventRepositoryContractSuite(
    "PostgresEventRepository",
    () => new PostgresEventRepository(database.db),
  );
});
