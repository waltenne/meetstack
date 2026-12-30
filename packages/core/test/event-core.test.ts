import { describe, expect, it } from "vitest";
import {
  EventConflictError,
  EventNotFoundError,
  EventService,
  EventValidationError,
  InMemoryEventRepository,
} from "../src/server.js";

describe("Wave 7 PR 1 — Event Core Foundation", () => {
  it("creates an event with an auto-provisioned default main-stage channel and rejects duplicate slugs", async () => {
    const service = new EventService(new InMemoryEventRepository());
    const { event, defaultChannel } = await service.createEvent({
      slug: "devopsdays-goiania-2027",
      name: "DevOpsDays Goiânia 2027",
      description: "Comunidade DevOps em Goiânia",
    });

    expect(event.status).toBe("draft");
    expect(defaultChannel.eventId).toBe(event.id);
    expect(defaultChannel.slug).toBe("main-stage");
    expect(defaultChannel.isDefault).toBe(true);
    expect(defaultChannel.revision).toBe(0);

    await expect(
      service.createEvent({
        slug: "devopsdays-goiania-2027",
        name: "Duplicate Slug",
      }),
    ).rejects.toThrow(EventConflictError);
  });

  it("enforces lifecycle state transitions and date range validation", async () => {
    const service = new EventService(new InMemoryEventRepository());
    await expect(
      service.createEvent({
        slug: "invalid-dates",
        name: "Invalid Dates",
        startsAt: "2027-06-10T12:00:00.000Z",
        endsAt: "2027-06-10T10:00:00.000Z",
      }),
    ).rejects.toThrow(EventValidationError);

    const { event } = await service.createEvent({
      slug: "portera-day-2027",
      name: "Portera Day 2027",
    });

    const scheduled = await service.updateEvent(event.id, {
      status: "scheduled",
    });
    expect(scheduled.status).toBe("scheduled");

    const live = await service.updateEvent(event.id, { status: "live" });
    expect(live.status).toBe("live");

    // Cannot go backwards from live -> draft
    await expect(
      service.updateEvent(event.id, { status: "draft" }),
    ).rejects.toThrow(EventConflictError);

    const ended = await service.updateEvent(event.id, { status: "ended" });
    expect(ended.status).toBe("ended");

    const archived = await service.updateEvent(event.id, {
      status: "archived",
    });
    expect(archived.status).toBe("archived");

    // Terminal state
    await expect(
      service.updateEvent(event.id, { status: "live" }),
    ).rejects.toThrow(EventConflictError);
  });

  it("binds sessions to channels, enforces optimistic concurrency on active activity, and exposes only public projection", async () => {
    const service = new EventService(new InMemoryEventRepository());
    const { event, defaultChannel } = await service.createEvent({
      slug: "amarrando-a-portera",
      name: "Amarrando a Portera",
      status: "live",
    });

    const trackCyber = await service.createChannel(event.id, {
      slug: "track-cyber",
      name: "Track Cyber",
    });

    const quizBinding = await service.bindSession(event.id, {
      channelId: defaultChannel.id,
      moduleType: "live-quiz",
      sessionCode: "QUIZ42",
      title: "Quiz de Abertura",
      isPublic: true,
    });

    const privateBinding = await service.bindSession(event.id, {
      channelId: trackCyber.id,
      moduleType: "live-presentations",
      sessionCode: "PRIV01",
      title: "Rehearsal Interno",
      isPublic: false,
    });

    // Private binding cannot be activated in public Hub
    await expect(
      service.setActiveActivity({
        eventId: event.id,
        channelId: trackCyber.id,
        bindingId: privateBinding.id,
      }),
    ).rejects.toThrow(EventConflictError);

    // Activate quiz on main-stage with expectedRevision=0 -> revision=1
    const updatedChannel = await service.setActiveActivity({
      eventId: event.id,
      channelId: defaultChannel.id,
      bindingId: quizBinding.id,
      expectedRevision: 0,
    });
    expect(updatedChannel.revision).toBe(1);
    expect(updatedChannel.activeBindingId).toBe(quizBinding.id);

    // Stale revision fails with EventConflictError
    await expect(
      service.setActiveActivity({
        eventId: event.id,
        channelId: defaultChannel.id,
        bindingId: null,
        expectedRevision: 0,
      }),
    ).rejects.toThrow(EventConflictError);

    // Public projection exposes only public fields & active activity
    const projection = await service.getPublicProjectionBySlug(
      "amarrando-a-portera",
    );
    expect(projection.channels).toHaveLength(2);
    const mainProj = projection.channels.find((c) => c.slug === "main-stage");
    expect(mainProj?.activeActivity).toEqual({
      bindingId: quizBinding.id,
      moduleType: "live-quiz",
      sessionCode: "QUIZ42",
      title: "Quiz de Abertura",
    });

    // Draft events are hidden from public projection
    const { event: draftEvent } = await service.createEvent({
      slug: "draft-only-event",
      name: "Draft Only",
    });
    await expect(
      service.getPublicProjectionBySlug(draftEvent.slug),
    ).rejects.toThrow(EventNotFoundError);
  });
});
