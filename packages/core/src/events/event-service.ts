import { randomUUID } from "node:crypto";
import {
  ALLOWED_EVENT_STATUS_TRANSITIONS,
  EventChannelCreateInputSchema,
  EventCreateInputSchema,
  EventPublicProjectionSchema,
  EventSessionBindInputSchema,
  EventUpdateInputSchema,
  type EventChannelRecord,
  type EventPublicProjection,
  type EventRecord,
  type EventSessionBindingRecord,
  type EventStatus,
} from "@meetstack/contracts";
import {
  EventConflictError,
  EventNotFoundError,
  EventValidationError,
  type EventRepository,
} from "./event-repository.js";

export class EventService {
  constructor(
    private readonly repository: EventRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async createEvent(
    rawInput: unknown,
  ): Promise<{ event: EventRecord; defaultChannel: EventChannelRecord }> {
    const input = EventCreateInputSchema.parse(rawInput);
    if (
      input.startsAt &&
      input.endsAt &&
      new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()
    ) {
      throw new EventValidationError(
        "A data de término deve ser posterior à data de início",
      );
    }
    const timestamp = this.now().toISOString();
    const eventId = randomUUID();
    const event: EventRecord = {
      id: eventId,
      slug: input.slug,
      name: input.name,
      description: input.description ?? null,
      branding: input.branding ?? {},
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      status: input.status ?? "draft",
      publicSettings: {
        allowChannelSwitching:
          input.publicSettings?.allowChannelSwitching ?? true,
        ...(input.publicSettings?.offlineBannerMessage
          ? { offlineBannerMessage: input.publicSettings.offlineBannerMessage }
          : {}),
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const defaultChannel: EventChannelRecord = {
      id: randomUUID(),
      eventId,
      slug: "main-stage",
      name: input.defaultChannelName ?? "Main Stage",
      isDefault: true,
      activeBindingId: null,
      revision: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    return this.repository.createEvent(event, defaultChannel);
  }

  async getEventById(id: string): Promise<EventRecord> {
    const found = await this.repository.getEventById(id);
    if (!found) throw new EventNotFoundError();
    return found;
  }

  async getEventBySlug(slug: string): Promise<EventRecord> {
    const found = await this.repository.getEventBySlug(slug);
    if (!found) throw new EventNotFoundError();
    return found;
  }

  async listEvents(): Promise<EventRecord[]> {
    return this.repository.listEvents();
  }

  async updateEvent(id: string, rawInput: unknown): Promise<EventRecord> {
    const existing = await this.getEventById(id);
    if (existing.status === "archived") {
      throw new EventConflictError("Eventos arquivados são imutáveis");
    }
    const input = EventUpdateInputSchema.parse(rawInput);

    if (input.status !== undefined && input.status !== existing.status) {
      this.assertValidStatusTransition(existing.status, input.status);
    }
    const nextStartsAt =
      input.startsAt !== undefined ? input.startsAt : existing.startsAt;
    const nextEndsAt =
      input.endsAt !== undefined ? input.endsAt : existing.endsAt;
    if (
      nextStartsAt &&
      nextEndsAt &&
      new Date(nextEndsAt).getTime() <= new Date(nextStartsAt).getTime()
    ) {
      throw new EventValidationError(
        "A data de término deve ser posterior à data de início",
      );
    }

    const updated = await this.repository.updateEvent(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.branding !== undefined ? { branding: input.branding } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.publicSettings !== undefined
        ? {
            publicSettings: {
              ...existing.publicSettings,
              ...input.publicSettings,
            },
          }
        : {}),
      updatedAt: this.now().toISOString(),
    });
    if (!updated) throw new EventNotFoundError();
    return updated;
  }

  async createChannel(
    eventId: string,
    rawInput: unknown,
  ): Promise<EventChannelRecord> {
    const event = await this.getEventById(eventId);
    if (event.status === "archived") {
      throw new EventConflictError(
        "Não é possível criar canais em um evento arquivado",
      );
    }
    const input = EventChannelCreateInputSchema.parse(rawInput);
    if (input.isDefault) {
      const existingChannels = await this.repository.listChannels(eventId);
      if (existingChannels.some((c) => c.isDefault)) {
        throw new EventConflictError("O evento já possui um canal padrão");
      }
    }
    const timestamp = this.now().toISOString();
    return this.repository.createChannel({
      id: randomUUID(),
      eventId,
      slug: input.slug,
      name: input.name,
      isDefault: input.isDefault ?? false,
      activeBindingId: null,
      revision: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  async listChannels(eventId: string): Promise<EventChannelRecord[]> {
    await this.getEventById(eventId);
    return this.repository.listChannels(eventId);
  }

  async bindSession(
    eventId: string,
    rawInput: unknown,
  ): Promise<EventSessionBindingRecord> {
    const event = await this.getEventById(eventId);
    if (event.status === "archived") {
      throw new EventConflictError(
        "Não é possível vincular sessões a um evento arquivado",
      );
    }
    const input = EventSessionBindInputSchema.parse(rawInput);
    const channel = await this.repository.getChannel(eventId, input.channelId);
    if (!channel) {
      throw new EventNotFoundError("Canal do evento não encontrado");
    }
    return this.repository.createBinding({
      id: randomUUID(),
      eventId,
      channelId: input.channelId,
      moduleType: input.moduleType,
      sessionCode: input.sessionCode,
      title: input.title,
      isPublic: input.isPublic,
      createdAt: this.now().toISOString(),
    });
  }

  async listBindings(
    eventId: string,
    channelId?: string,
  ): Promise<EventSessionBindingRecord[]> {
    await this.getEventById(eventId);
    return this.repository.listBindings(eventId, channelId);
  }

  async unbindSession(eventId: string, bindingId: string): Promise<void> {
    const event = await this.getEventById(eventId);
    if (event.status === "archived") {
      throw new EventConflictError(
        "Não é possível remover vínculos de um evento arquivado",
      );
    }
    const removed = await this.repository.deleteBinding(eventId, bindingId);
    if (!removed) throw new EventNotFoundError("Vínculo não encontrado");
  }

  async setActiveActivity(params: {
    eventId: string;
    channelId: string;
    bindingId: string | null;
    expectedRevision?: number;
  }): Promise<EventChannelRecord> {
    const event = await this.getEventById(params.eventId);
    if (event.status === "ended" || event.status === "archived") {
      throw new EventConflictError(
        "Não é possível alterar atividade ativa em evento encerrado ou arquivado",
      );
    }
    if (params.bindingId !== null) {
      const binding = await this.repository.getBinding(
        params.eventId,
        params.bindingId,
      );
      if (!binding || binding.channelId !== params.channelId) {
        throw new EventNotFoundError(
          "Vínculo de sessão não pertence ao canal informado",
        );
      }
      if (!binding.isPublic) {
        throw new EventConflictError(
          "Atividades privadas não podem ser ativadas no Hub público",
        );
      }
    }
    return this.repository.setChannelActiveBinding({
      eventId: params.eventId,
      channelId: params.channelId,
      activeBindingId: params.bindingId,
      expectedRevision: params.expectedRevision,
      updatedAt: this.now().toISOString(),
    });
  }

  async getPublicProjectionBySlug(
    slug: string,
  ): Promise<EventPublicProjection> {
    const event = await this.getEventBySlug(slug);
    if (event.status === "draft" || event.status === "archived") {
      throw new EventNotFoundError("Evento indisponível publicamente");
    }
    const [channels, bindings] = await Promise.all([
      this.repository.listChannels(event.id),
      this.repository.listBindings(event.id),
    ]);
    const bindingById = new Map(bindings.map((b) => [b.id, b]));
    return EventPublicProjectionSchema.parse({
      id: event.id,
      slug: event.slug,
      name: event.name,
      description: event.description,
      branding: event.branding,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      status: event.status,
      publicSettings: event.publicSettings,
      channels: channels.map((ch) => {
        const active =
          event.status === "live" && ch.activeBindingId
            ? bindingById.get(ch.activeBindingId)
            : undefined;
        return {
          id: ch.id,
          slug: ch.slug,
          name: ch.name,
          isDefault: ch.isDefault,
          revision: ch.revision,
          activeActivity:
            active && active.isPublic
              ? {
                  bindingId: active.id,
                  moduleType: active.moduleType,
                  sessionCode: active.sessionCode,
                  title: active.title,
                }
              : null,
        };
      }),
    });
  }

  private assertValidStatusTransition(from: EventStatus, to: EventStatus) {
    const allowed = ALLOWED_EVENT_STATUS_TRANSITIONS[from];
    if (!allowed.includes(to)) {
      throw new EventConflictError(
        `Transição de status inválida: ${from} -> ${to}`,
      );
    }
  }
}
