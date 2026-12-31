import { useCallback, useEffect, useRef, useState } from "react";
import type {
  EventPublicActivity,
  EventPublicProjection,
} from "@meetstack/contracts";
import { createRequestDeduplicator } from "@meetstack/realtime";
import { eventApi, EventApiError } from "./event-api.js";

const publicHubDeduplicator = createRequestDeduplicator();

export function computeJitteredPollDelay(
  baseMs: number,
  jitterFraction = 0.25,
  randomValue = Math.random(),
): number {
  const spread = baseMs * jitterFraction;
  return Math.max(1000, Math.round(baseMs + (randomValue * 2 - 1) * spread));
}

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

    let timer: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;
    let backoffMs = pollIntervalMs;

    const scheduleNext = (delayMs: number) => {
      if (!mountedRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void runCycle();
      }, delayMs);
    };

    const runCycle = async () => {
      if (!mountedRef.current) return;
      activeController?.abort();
      activeController = new AbortController();
      try {
        await fetchSnapshot(activeController.signal);
        backoffMs = pollIntervalMs;
        scheduleNext(computeJitteredPollDelay(pollIntervalMs));
      } catch {
        backoffMs = Math.min(30000, backoffMs * 2);
        scheduleNext(computeJitteredPollDelay(backoffMs));
      }
    };

    const onOnline = () => {
      setOffline(false);
      backoffMs = pollIntervalMs;
      void runCycle();
    };
    const onOffline = () => {
      setOffline(true);
      setReconnecting(true);
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
    }

    void runCycle();

    return () => {
      mountedRef.current = false;
      activeController?.abort();
      if (timer) clearTimeout(timer);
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
