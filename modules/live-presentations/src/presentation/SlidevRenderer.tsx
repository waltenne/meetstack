import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { toSafeUrl } from "./safe-url.js";
import {
  SlidevBridgeEnvelopeSchema,
  SlidevRuntimeStateSchema,
  type SlidevBridgeCommandType,
  type SlidevColorMode,
} from "@meetstack/contracts";

export interface SlidevBridgeState {
  currentSlide: number;
  totalSlides: number;
  currentStep: number;
  initialStep: number;
  totalSteps: number | null;
  hasNext: boolean;
  hasPrevious: boolean;
  colorMode: SlidevColorMode;
  revision: number;
}

/** Imperative access used by the stage to execute confirmed playback commands. */
export interface SlidevRendererHandle {
  executeCommand: (
    type: SlidevBridgeCommandType,
    payload?: Record<string, unknown>,
  ) => Promise<SlidevBridgeState>;
  isReady: () => boolean;
  contentWindow: () => Window | null;
}

export interface SlidevRendererProps {
  src: string;
  title: string;
  currentSlide?: number;
  currentStep?: number;
  colorMode?: SlidevColorMode;
  interactive?: boolean;
  /** When false, runtime navigation is driven exclusively via imperative executeCommand(). */
  syncPropsToRuntime?: boolean;
  onBridgeReady?: (state: SlidevBridgeState) => void;
  onStateChange?: (state: SlidevBridgeState) => void;
  className?: string;
  ref?: React.Ref<SlidevRendererHandle>;
}

function randomHexToken(bytes = 12): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function SlidevRenderer({
  src,
  title,
  currentSlide = 1,
  currentStep = 0,
  colorMode = "auto",
  interactive = true,
  syncPropsToRuntime = true,
  onBridgeReady,
  onStateChange,
  className = "",
  channelIdProp,
  nonceProp,
  ref,
}: SlidevRendererProps & { channelIdProp?: string; nonceProp?: string }) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const onBridgeReadyRef = useRef(onBridgeReady);
  const onStateChangeRef = useRef(onStateChange);
  const lastRuntimeStateRef = useRef<{ slide: number; step: number } | null>(
    null,
  );
  onBridgeReadyRef.current = onBridgeReady;
  onStateChangeRef.current = onStateChange;
  const pendingRef = useRef(
    new Map<
      string,
      {
        resolve: (state: SlidevBridgeState) => void;
        reject: (error: Error) => void;
        timer: ReturnType<typeof setTimeout>;
      }
    >(),
  );

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    const pending = pendingRef.current;
    return () => {
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
    };
  }, []);

  const channel = useMemo(
    () => ({
      channelId: channelIdProp || `ms-${crypto.randomUUID()}`,
      nonce: nonceProp || randomHexToken(16),
    }),
    [channelIdProp, nonceProp],
  );

  const iframeSrc = useMemo(() => {
    const sep = src.includes("?") ? "&" : "?";
    return `${src}${sep}ms_channel=${encodeURIComponent(channel.channelId)}&ms_nonce=${encodeURIComponent(channel.nonce)}`;
  }, [src, channel]);

  const sendCommand = (
    type: SlidevBridgeCommandType,
    payload: Record<string, unknown> = {},
    messageId: string = crypto.randomUUID(),
  ) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        protocol: "meetstack-slidev-bridge",
        version: "1.1.0",
        channelId: channel.channelId,
        nonce: channel.nonce,
        messageId,
        kind: "command",
        type,
        payload,
        timestamp: Date.now(),
      },
      "*",
    );
  };

  useImperativeHandle(
    ref,
    () => ({
      isReady: () => readyRef.current,
      contentWindow: () => iframeRef.current?.contentWindow ?? null,
      executeCommand: (type, payload = {}) =>
        new Promise<SlidevBridgeState>((resolve, reject) => {
          if (!readyRef.current) {
            reject(new Error("Slidev bridge not ready"));
            return;
          }
          const messageId = crypto.randomUUID();
          const timer = setTimeout(() => {
            pendingRef.current.delete(messageId);
            reject(new Error("Slidev bridge command timeout"));
          }, 6000);
          pendingRef.current.set(messageId, { resolve, reject, timer });
          sendCommand(type, payload, messageId);
        }),
    }),
    // sendCommand only closes over channel and iframeRef.
    [channel],
  );

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (
        event.source !== iframeRef.current?.contentWindow ||
        event.origin !== "null"
      )
        return;
      const parsed = SlidevBridgeEnvelopeSchema.safeParse(event.data);
      if (!parsed.success || parsed.data.kind !== "event") return;
      const data = parsed.data;
      if (
        data.channelId !== channel.channelId ||
        data.nonce !== channel.nonce
      ) {
        return;
      }

      const pending =
        typeof data.payload.commandId === "string"
          ? pendingRef.current.get(data.payload.commandId)
          : undefined;
      if (data.type === "COMMAND_FAILED") {
        if (pending) {
          clearTimeout(pending.timer);
          pendingRef.current.delete(String(data.payload.commandId));
          pending.reject(
            new Error(String(data.payload.error ?? "Slidev command failed")),
          );
        }
        return;
      }

      const snapshot = SlidevRuntimeStateSchema.safeParse(data.payload.state);
      if (!snapshot.success || data.revision === undefined) return;
      const state = { ...snapshot.data, revision: data.revision };

      if (data.type === "BRIDGE_READY") {
        lastRuntimeStateRef.current = {
          slide: state.currentSlide,
          step: state.currentStep,
        };
        setReady(true);
        onBridgeReadyRef.current?.(state);
      } else if (data.type === "STATE_CHANGED" || data.type === "COMMAND_ACK") {
        lastRuntimeStateRef.current = {
          slide: state.currentSlide,
          step: state.currentStep,
        };
        onStateChangeRef.current?.(state);
        if (data.type === "COMMAND_ACK" && pending) {
          clearTimeout(pending.timer);
          pendingRef.current.delete(String(data.payload.commandId));
          pending.resolve(state);
        }
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [channel]);

  useEffect(() => {
    if (!syncPropsToRuntime) return;
    if (ready) {
      if (
        lastRuntimeStateRef.current &&
        lastRuntimeStateRef.current.slide === currentSlide &&
        lastRuntimeStateRef.current.step === currentStep
      ) {
        return;
      }
      sendCommand("GO_TO_STEP", { slide: currentSlide, step: currentStep });
      return;
    }
    try {
      const win = iframeRef.current?.contentWindow;
      if (win && win.location) {
        const targetHash =
          currentStep > 0
            ? `#/${currentSlide}?clicks=${currentStep}`
            : `#/${currentSlide}`;
        if (win.location.hash !== targetHash) {
          win.location.hash = targetHash;
        }
      }
    } catch {
      // Cross-origin fallback ignored
    }
  }, [ready, currentSlide, currentStep, syncPropsToRuntime]);

  useEffect(() => {
    if (!ready) return;
    sendCommand("SET_COLOR_MODE", { colorMode });
  }, [ready, colorMode]);

  return (
    <div
      className={`relative w-full h-full min-h-[360px] bg-black overflow-hidden ${className}`}
    >
      <iframe
        ref={iframeRef}
        src={toSafeUrl(iframeSrc)}
        title={title}
        sandbox="allow-scripts"
        allow="fullscreen"
        referrerPolicy="no-referrer"
        style={{ minHeight: "360px" }}
        className={`w-full h-full border-0 ${interactive ? "" : "pointer-events-none"}`}
      />
    </div>
  );
}
