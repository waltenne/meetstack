import { useCallback, useEffect, useRef, useState } from "react";
import type {
  EventPublicActivity,
  EventPublicProjection,
} from "@meetstack/contracts";
import {
  createRequestDeduplicator,
  createSerializedPoller,
} from "@meetstack/realtime";
import { eventApi, EventApiError } from "./event-api.js";

const publicHubDeduplicator = createRequestDeduplicator();

export interface PublicEventHubState {
  event: EventPublicProjection | null;
  loading: boolean;
  notFound: boolean;
  reconnecting: boolean;
  offline: boolean;
  error: string | null;
  activityChangedNotice: EventPublicActivity | null;
  dismissActivityNotice: () => void;
  refresh: () => Promise<void>;
}

export function usePublicEventHub(
  slug: string,
  selectedChannelId: string | null,
  pollIntervalMs = 5000,
): PublicEventHubState {
  const [event, setEvent] = useState<EventPublicProjection | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [offline, setOffline] = useState(() =>
    typeof navigator === "undefined" ? false : !navigator.onLine,
  );
  const [error, setError] = useState<string | null>(null);
  const [activityChangedNotice, setActivityChangedNotice] =
    useState<EventPublicActivity | null>(null);

  const mountedRef = useRef(true);
  const lastActivityIdRef = useRef<string | null | undefined>(undefined);
  const selectedChannelIdRef = useRef<string | null>(selectedChannelId);
  selectedChannelIdRef.current = selectedChannelId;

  const fetchSnapshot = useCallback(
    async (externalSignal?: AbortSignal) => {
      const controller = new AbortController();
      const signal = externalSignal ?? controller.signal;
      try {
        const data = await publicHubDeduplicator.run(
          `public-event:${slug}`,
          () => eventApi.getPublicEvent(slug, signal),
        );
        if (!mountedRef.current) return;

        const targetChannel =
          data.channels.find((c) => c.id === selectedChannelIdRef.current) ??
          data.channels.find((c) => c.isDefault) ??
          data.channels[0];
        const nextActivity = targetChannel?.activeActivity ?? null;
        const nextId = nextActivity?.bindingId ?? null;

        if (
          lastActivityIdRef.current !== undefined &&
          lastActivityIdRef.current !== nextId &&
          nextActivity !== null
        ) {
          setActivityChangedNotice(nextActivity);
        }
        lastActivityIdRef.current = nextId;

        setEvent(data);
        setNotFound(false);
        setReconnecting(false);
        setError(null);
      } catch (err) {
        if (!mountedRef.current || signal.aborted) return;
        if (err instanceof EventApiError && err.status === 404) {
          setNotFound(true);
          setEvent(null);
          setReconnecting(false);
          setError(null);
        } else {
          setReconnecting(true);
          setError(err instanceof Error ? err.message : "Erro de conexão");
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [slug],
  );

  useEffect(() => {
    mountedRef.current = true;
    lastActivityIdRef.current = undefined;
    setLoading(true);
    setNotFound(false);
    setActivityChangedNotice(null);

    const onOnline = () => {
      setOffline(false);
      void fetchSnapshot();
    };
    const onOffline = () => {
      setOffline(true);
      setReconnecting(true);
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
    }

    const poller = createSerializedPoller((signal) => fetchSnapshot(signal), {
      intervalMs: pollIntervalMs,
      immediate: true,
    });
    poller.start();

    return () => {
      mountedRef.current = false;
      poller.stop();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      }
    };
  }, [fetchSnapshot, pollIntervalMs]);

  return {
    event,
    loading,
    notFound,
    reconnecting,
    offline,
    error,
    activityChangedNotice,
    dismissActivityNotice: () => setActivityChangedNotice(null),
    refresh: fetchSnapshot,
  };
}
