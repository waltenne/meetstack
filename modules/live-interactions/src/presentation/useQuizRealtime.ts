import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  buildResilientSocketOptions,
  createSerializedPoller,
  createVersionGuard,
} from "@meetstack/realtime";
import {
  QuizEvents,
  type QuizHostStateV2,
  type QuizPublicStateV2,
} from "@meetstack/contracts";

export interface UseQuizRealtimeOptions<TState> {
  sessionId: string | null;
  role: "host" | "screen" | "participant";
  hostToken?: string;
  participantId?: string;
  participantToken?: string;
  enabled?: boolean;
  onState: (state: TState) => void;
  fallbackFetch?: () => Promise<TState>;
}

const ALL_QUIZ_EVENTS = Object.values(QuizEvents);

/**
 * Unified Socket.IO (/quiz) hook with monotonic stateVersion guard,
 * automatic reconnection, and low-frequency HTTP fallback ONLY when disconnected.
 */
export function useQuizRealtime<
  TState extends QuizPublicStateV2 | QuizHostStateV2,
>({
  sessionId,
  role,
  hostToken,
  participantId,
  participantToken,
  enabled = true,
  onState,
  fallbackFetch,
}: UseQuizRealtimeOptions<TState>) {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const versionGuardRef = useRef(createVersionGuard());
  const onStateRef = useRef(onState);
  const fallbackRef = useRef(fallbackFetch);
  onStateRef.current = onState;
  fallbackRef.current = fallbackFetch;

  useEffect(() => {
    if (!enabled || !sessionId) return;
    const guard = versionGuardRef.current;
    guard.reset();
    const epoch = guard.captureEpoch();

    const applyIfFresh = (incoming: unknown) => {
      if (!guard.isCurrentEpoch(epoch)) return;
      if (!incoming || typeof incoming !== "object") return;
      const candidate = incoming as TState;
      if (typeof candidate.stateVersion !== "number") return;
      if (!guard.accept(candidate.stateVersion)) return;
      onStateRef.current(candidate);
    };

    const socket = io(
      "/quiz",
      buildResilientSocketOptions({
        reconnectionAttempts: Infinity,
        reconnectionDelay: 600,
        reconnectionDelayMax: 4000,
        auth: {
          sessionId,
          role,
          ...(hostToken ? { hostToken } : {}),
          ...(participantId ? { participantId } : {}),
          ...(participantToken ? { participantToken } : {}),
        },
      }),
    );
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setReconnecting(false);
      // Force refresh on reconnect to reconcile any missed transitions
      if (fallbackRef.current) {
        void fallbackRef
          .current()
          .then(applyIfFresh)
          .catch(() => {});
      }
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setReconnecting(true);
    });

    socket.on("connect_error", () => {
      setConnected(false);
      setReconnecting(true);
    });

    for (const evt of ALL_QUIZ_EVENTS) {
      socket.on(evt, applyIfFresh);
    }

    // Serialized fallback polling ONLY while socket is disconnected
    const fallbackPoller = createSerializedPoller(
      async (signal) => {
        if (socket.connected || !fallbackRef.current || signal.aborted) return;
        const snapshot = await fallbackRef.current();
        if (!signal.aborted) {
          applyIfFresh(snapshot);
        }
      },
      { intervalMs: 2500, immediate: false, maxBackoffMs: 10000 },
    );
    fallbackPoller.start();

    return () => {
      guard.reset();
      fallbackPoller.stop();
      socket.off("connect");
      socket.off("disconnect");
      socket.off("connect_error");
      for (const evt of ALL_QUIZ_EVENTS) {
        socket.off(evt, applyIfFresh);
      }
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setReconnecting(false);
    };
  }, [enabled, sessionId, role, hostToken, participantId, participantToken]);

  const emitStageAudioStatus = useCallback(
    (audioEnabled: boolean) => {
      if (role !== "screen" || !socketRef.current?.connected) return;
      socketRef.current.emit("quiz:stage:audio", { enabled: audioEnabled });
    },
    [role],
  );

  return { connected, reconnecting, emitStageAudioStatus };
}
