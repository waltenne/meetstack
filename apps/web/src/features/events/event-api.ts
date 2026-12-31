import type {
  EventChannelCreateInput,
  EventChannelRecord,
  EventCreateInput,
  EventPublicProjection,
  EventRecord,
  EventSessionBindInput,
  EventSessionBindingRecord,
  EventUpdateInput,
} from "@meetstack/contracts";
import { studioFetch } from "@meetstack/ui";

export class EventApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "EventApiError";
  }
}

export interface EventDetailResponse {
  event: EventRecord;
  channels: EventChannelRecord[];
  bindings: EventSessionBindingRecord[];
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }
  const body = (await res.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new EventApiError(
      res.status,
      body.code ?? "REQUEST_FAILED",
      body.message ?? `HTTP ${res.status}`,
    );
  }
  return body as T;
}

export const eventApi = {
  async getPublicEvent(
    slug: string,
    signal?: AbortSignal,
  ): Promise<EventPublicProjection> {
    const res = await fetch(`/api/events/public/${encodeURIComponent(slug)}`, {
      signal,
      cache: "no-store",
    });
    return parseResponse<EventPublicProjection>(res);
  },

  async listEvents(signal?: AbortSignal): Promise<EventRecord[]> {
    const res = await studioFetch("/api/events", { signal });
    const data = await parseResponse<{ events: EventRecord[] }>(res);
    return data.events;
  },

  async getEventDetail(
    eventId: string,
    signal?: AbortSignal,
  ): Promise<EventDetailResponse> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(eventId)}`,
      {
        signal,
      },
    );
    return parseResponse<EventDetailResponse>(res);
  },

  async createEvent(
    input: EventCreateInput,
  ): Promise<{ event: EventRecord; defaultChannel: EventChannelRecord }> {
    const res = await studioFetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return parseResponse<{
      event: EventRecord;
      defaultChannel: EventChannelRecord;
    }>(res);
  },

  async updateEvent(
    eventId: string,
    input: EventUpdateInput,
  ): Promise<EventRecord> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(eventId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const data = await parseResponse<{ event: EventRecord }>(res);
    return data.event;
  },

  async createChannel(
    eventId: string,
    input: EventChannelCreateInput,
  ): Promise<EventChannelRecord> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(eventId)}/channels`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const data = await parseResponse<{ channel: EventChannelRecord }>(res);
    return data.channel;
  },

  async bindSession(
    eventId: string,
    input: EventSessionBindInput,
  ): Promise<EventSessionBindingRecord> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(eventId)}/bindings`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const data = await parseResponse<{ binding: EventSessionBindingRecord }>(
      res,
    );
    return data.binding;
  },

  async unbindSession(eventId: string, bindingId: string): Promise<void> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(eventId)}/bindings/${encodeURIComponent(bindingId)}`,
      { method: "DELETE" },
    );
    await parseResponse<void>(res);
  },

  async setActiveActivity(params: {
    eventId: string;
    channelId: string;
    bindingId: string | null;
    expectedRevision: number;
  }): Promise<EventChannelRecord> {
    const res = await studioFetch(
      `/api/events/${encodeURIComponent(params.eventId)}/channels/${encodeURIComponent(params.channelId)}/active`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bindingId: params.bindingId,
          expectedRevision: params.expectedRevision,
        }),
      },
    );
    const data = await parseResponse<{ channel: EventChannelRecord }>(res);
    return data.channel;
  },
};
