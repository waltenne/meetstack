import type {
  EventChannelRecord,
  EventRecord,
  EventSessionBindingRecord,
} from "@meetstack/contracts";

export class EventNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message = "Evento não encontrado") {
    super(message);
    this.name = "EventNotFoundError";
  }
}

export class EventConflictError extends Error {
  readonly statusCode = 409;
  constructor(message = "Conflito no estado do evento") {
    super(message);
    this.name = "EventConflictError";
  }
}

export class EventValidationError extends Error {
  readonly statusCode = 400;
  constructor(message = "Dados de evento inválidos") {
    super(message);
    this.name = "EventValidationError";
  }
}

export interface EventRepository {
  createEvent(
    event: EventRecord,
    defaultChannel: EventChannelRecord,
  ): Promise<{ event: EventRecord; defaultChannel: EventChannelRecord }>;
  getEventById(id: string): Promise<EventRecord | null>;
  getEventBySlug(slug: string): Promise<EventRecord | null>;
  listEvents(): Promise<EventRecord[]>;
  updateEvent(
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
  ): Promise<EventRecord | null>;

  createChannel(channel: EventChannelRecord): Promise<EventChannelRecord>;
  listChannels(eventId: string): Promise<EventChannelRecord[]>;
  getChannel(
    eventId: string,
    channelId: string,
  ): Promise<EventChannelRecord | null>;
  setChannelActiveBinding(params: {
    eventId: string;
    channelId: string;
    activeBindingId: string | null;
    expectedRevision?: number;
    updatedAt: string;
  }): Promise<EventChannelRecord>;

  createBinding(
    binding: EventSessionBindingRecord,
  ): Promise<EventSessionBindingRecord>;
  listBindings(
    eventId: string,
    channelId?: string,
  ): Promise<EventSessionBindingRecord[]>;
  getBinding(
    eventId: string,
    bindingId: string,
  ): Promise<EventSessionBindingRecord | null>;
  deleteBinding(eventId: string, bindingId: string): Promise<boolean>;
}
