import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  EventPublicActivity,
  EventPublicProjection,
} from "@meetstack/contracts";
import { createRequestDeduplicator } from "@meetstack/realtime";
import { eventApi, EventApiError } from "./event-api.js";

const publicHubDeduplicator = createRequestDeduplicator();
const CONNECTED_FALLBACK_POLL_MS = 60_000;
const DISCONNECTED_FALLBACK_POLL_MS = 10_000;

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
  pollIntervalMs = CONNECTED_FALLBACK_POLL_MS,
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
    let pushTimer: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;
    let socketConnected = false;
    let backoffMs = DISCONNECTED_FALLBACK_POLL_MS;

    const currentBasePollMs = () =>
      socketConnected ? pollIntervalMs : DISCONNECTED_FALLBACK_POLL_MS;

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
        backoffMs = currentBasePollMs();
        scheduleNext(computeJitteredPollDelay(currentBasePollMs()));
      } catch {
        backoffMs = Math.min(60_000, backoffMs * 2);
        scheduleNext(computeJitteredPollDelay(backoffMs));
      }
    };

    let socket: Socket | null = null;
    if (typeof window !== "undefined") {
      socket = io(`${window.location.origin}/events`, {
        path: "/socket.io",
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10_000,
      });

      socket.on("connect", () => {
        socketConnected = true;
        socket?.emit("event:subscribe", { slug });
        if (mountedRef.current) {
          setReconnecting(false);
          scheduleNext(computeJitteredPollDelay(pollIntervalMs));
        }
      });

      socket.on("disconnect", () => {
        socketConnected = false;
        if (mountedRef.current) {
          scheduleNext(computeJitteredPollDelay(DISCONNECTED_FALLBACK_POLL_MS));
        }
      });

      socket.on(
        "event:updated",
        (msg: {
          slug?: string;
          reason?: string;
          projection?: EventPublicProjection | null;
        }) => {
          if (!mountedRef.current || msg?.slug !== slug) return;
          if (msg.reason === "event_archived") {
            setNotFound(true);
            setEvent(null);
            return;
          }
          if (msg.projection) {
            const targetChannel =
              msg.projection.channels.find(
                (c) => c.id === selectedChannelIdRef.current,
              ) ??
              msg.projection.channels.find((c) => c.isDefault) ??
              msg.projection.channels[0];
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
            setEvent(msg.projection);
            setNotFound(false);
            setReconnecting(false);
            return;
          }
          // Fallback: spread HTTP refreshes across 0-800ms if no inline projection was pushed.
          if (pushTimer) clearTimeout(pushTimer);
          pushTimer = setTimeout(
            () => {
              void runCycle();
            },
            Math.round(Math.random() * 800),
          );
        },
      );
    }

    const onOnline = () => {
      setOffline(false);
      backoffMs = currentBasePollMs();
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
      if (pushTimer) clearTimeout(pushTimer);
      if (socket) {
        socket.emit("event:unsubscribe", { slug });
        socket.removeAllListeners();
        socket.disconnect();
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      }
    };
  }, [fetchSnapshot, pollIntervalMs, slug]);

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
