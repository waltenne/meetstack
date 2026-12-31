import { useCallback, useEffect, useRef, useState } from "react";
import type {
  EventChannelCreateInput,
  EventCreateInput,
  EventRecord,
  EventSessionBindInput,
  EventUpdateInput,
} from "@meetstack/contracts";
import { createRequestDeduplicator } from "@meetstack/realtime";
import {
  eventApi,
  EventApiError,
  type EventDetailResponse,
} from "./event-api.js";

const listDeduplicator = createRequestDeduplicator();
const detailDeduplicator = createRequestDeduplicator();

export function useEventList(enabled: boolean) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    try {
      const data = await listDeduplicator.run("events:list", () =>
        eventApi.listEvents(controller.signal),
      );
      if (mountedRef.current) {
        setEvents(data);
      }
    } catch (err) {
      if (mountedRef.current && !controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar eventos",
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    mountedRef.current = true;
    void reload();
    return () => {
      mountedRef.current = false;
    };
  }, [reload]);

  const createEvent = useCallback(
    async (input: EventCreateInput) => {
      const created = await eventApi.createEvent(input);
      await reload();
      return created;
    },
    [reload],
  );

  const updateEvent = useCallback(
    async (eventId: string, input: EventUpdateInput) => {
      const updated = await eventApi.updateEvent(eventId, input);
      await reload();
      return updated;
    },
    [reload],
  );

  return { events, loading, error, reload, createEvent, updateEvent };
}

export function useEventWorkspace(eventId: string | null) {
  const [detail, setDetail] = useState<EventDetailResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(eventId));
  const [error, setError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const reload = useCallback(async () => {
    if (!eventId) {
      setDetail(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    try {
      const data = await detailDeduplicator.run(
        `events:detail:${eventId}`,
        () => eventApi.getEventDetail(eventId, controller.signal),
      );
      if (mountedRef.current) {
        setDetail(data);
      }
    } catch (err) {
      if (mountedRef.current && !controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : "Erro ao carregar evento",
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [eventId]);

  useEffect(() => {
    mountedRef.current = true;
    setConflictNotice(null);
    void reload();
    return () => {
      mountedRef.current = false;
    };
  }, [reload]);

  const updateEvent = useCallback(
    async (input: EventUpdateInput) => {
      if (!eventId) return;
      await eventApi.updateEvent(eventId, input);
      await reload();
    },
    [eventId, reload],
  );

  const createChannel = useCallback(
    async (input: EventChannelCreateInput) => {
      if (!eventId) return;
      await eventApi.createChannel(eventId, input);
      await reload();
    },
    [eventId, reload],
  );

  const bindSession = useCallback(
    async (input: EventSessionBindInput) => {
      if (!eventId) return;
      await eventApi.bindSession(eventId, input);
      await reload();
    },
    [eventId, reload],
  );

  const unbindSession = useCallback(
    async (bindingId: string) => {
      if (!eventId) return;
      await eventApi.unbindSession(eventId, bindingId);
      await reload();
    },
    [eventId, reload],
  );

  const setActiveActivity = useCallback(
    async (params: {
      channelId: string;
      bindingId: string | null;
      expectedRevision: number;
    }) => {
      if (!eventId) return false;
      setConflictNotice(null);
      try {
        await eventApi.setActiveActivity({
          eventId,
          channelId: params.channelId,
          bindingId: params.bindingId,
          expectedRevision: params.expectedRevision,
        });
        await reload();
        return true;
      } catch (err) {
        if (err instanceof EventApiError && err.status === 409) {
          setConflictNotice(err.message);
          await reload();
          return false;
        }
        throw err;
      }
    },
    [eventId, reload],
  );

  return {
    detail,
    loading,
    error,
    conflictNotice,
    clearConflictNotice: () => setConflictNotice(null),
    reload,
    updateEvent,
    createChannel,
    bindSession,
    unbindSession,
    setActiveActivity,
  };
}
