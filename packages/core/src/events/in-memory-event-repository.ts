import type {
  EventChannelRecord,
  EventRecord,
  EventSessionBindingRecord,
} from "@meetstack/contracts";
import {
  EventConflictError,
  EventNotFoundError,
  type EventRepository,
} from "./event-repository.js";

export class InMemoryEventRepository implements EventRepository {
  private readonly events = new Map<string, EventRecord>();
  private readonly channels = new Map<string, EventChannelRecord>();
  private readonly bindings = new Map<string, EventSessionBindingRecord>();

  async createEvent(
    event: EventRecord,
    defaultChannel: EventChannelRecord,
  ): Promise<{ event: EventRecord; defaultChannel: EventChannelRecord }> {
    for (const existing of this.events.values()) {
      if (existing.slug === event.slug) {
        throw new EventConflictError(`Slug de evento já em uso: ${event.slug}`);
      }
    }
    this.events.set(event.id, structuredClone(event));
    this.channels.set(defaultChannel.id, structuredClone(defaultChannel));
    return {
      event: structuredClone(event),
      defaultChannel: structuredClone(defaultChannel),
    };
  }

  async getEventById(id: string): Promise<EventRecord | null> {
    const found = this.events.get(id);
    return found ? structuredClone(found) : null;
  }

  async getEventBySlug(slug: string): Promise<EventRecord | null> {
    for (const event of this.events.values()) {
      if (event.slug === slug) return structuredClone(event);
    }
    return null;
  }

  async listEvents(): Promise<EventRecord[]> {
    return Array.from(this.events.values())
      .map((e) => structuredClone(e))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateEvent(
    id: string,
    patch: Partial<
      Pick<
        EventRecord,
        | "name"
        | "description"
        | "branding"
        | "startsAt"
        | "endsAt"
        | "status"
        | "publicSettings"
        | "updatedAt"
      >
    >,
  ): Promise<EventRecord | null> {
    const existing = this.events.get(id);
    if (!existing) return null;
    const updated: EventRecord = {
      ...existing,
      ...patch,
    };
    this.events.set(id, structuredClone(updated));
    return structuredClone(updated);
  }

  async createChannel(
    channel: EventChannelRecord,
  ): Promise<EventChannelRecord> {
    for (const existing of this.channels.values()) {
      if (
        existing.eventId === channel.eventId &&
        existing.slug === channel.slug
      ) {
        throw new EventConflictError(
          `Canal já existe neste evento: ${channel.slug}`,
        );
      }
    }
    this.channels.set(channel.id, structuredClone(channel));
    return structuredClone(channel);
  }

  async listChannels(eventId: string): Promise<EventChannelRecord[]> {
    return Array.from(this.channels.values())
      .filter((c) => c.eventId === eventId)
      .map((c) => structuredClone(c))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  }

  async getChannel(
    eventId: string,
    channelId: string,
  ): Promise<EventChannelRecord | null> {
    const found = this.channels.get(channelId);
    if (!found || found.eventId !== eventId) return null;
    return structuredClone(found);
  }

  async setChannelActiveBinding(params: {
    eventId: string;
    channelId: string;
    activeBindingId: string | null;
    expectedRevision?: number;
    updatedAt: string;
  }): Promise<EventChannelRecord> {
    const found = this.channels.get(params.channelId);
    if (!found || found.eventId !== params.eventId) {
      throw new EventNotFoundError("Canal do evento não encontrado");
    }
    if (
      params.expectedRevision !== undefined &&
      found.revision !== params.expectedRevision
    ) {
      throw new EventConflictError(
        `Revisão desatualizada: esperado ${params.expectedRevision}, atual ${found.revision}`,
      );
    }
    const updated: EventChannelRecord = {
      ...found,
      activeBindingId: params.activeBindingId,
      revision: found.revision + 1,
      updatedAt: params.updatedAt,
    };
    this.channels.set(found.id, structuredClone(updated));
    return structuredClone(updated);
  }

  async createBinding(
    binding: EventSessionBindingRecord,
  ): Promise<EventSessionBindingRecord> {
    for (const existing of this.bindings.values()) {
      if (
        existing.channelId === binding.channelId &&
        existing.moduleType === binding.moduleType &&
        existing.sessionCode === binding.sessionCode
      ) {
        throw new EventConflictError(
          `Sessão ${binding.moduleType}:${binding.sessionCode} já vinculada a este canal`,
        );
      }
    }
    this.bindings.set(binding.id, structuredClone(binding));
    return structuredClone(binding);
  }

  async listBindings(
    eventId: string,
    channelId?: string,
  ): Promise<EventSessionBindingRecord[]> {
    return Array.from(this.bindings.values())
      .filter(
        (b) =>
          b.eventId === eventId &&
          (channelId === undefined || b.channelId === channelId),
      )
      .map((b) => structuredClone(b));
  }

  async getBinding(
    eventId: string,
    bindingId: string,
  ): Promise<EventSessionBindingRecord | null> {
    const found = this.bindings.get(bindingId);
    if (!found || found.eventId !== eventId) return null;
    return structuredClone(found);
  }

  async deleteBinding(eventId: string, bindingId: string): Promise<boolean> {
    const found = this.bindings.get(bindingId);
    if (!found || found.eventId !== eventId) return false;
    this.bindings.delete(bindingId);
    for (const channel of this.channels.values()) {
      if (channel.activeBindingId === bindingId) {
        this.channels.set(channel.id, {
          ...channel,
          activeBindingId: null,
          revision: channel.revision + 1,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    return true;
  }
}
