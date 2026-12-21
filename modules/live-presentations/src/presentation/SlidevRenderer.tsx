import { useEffect, useMemo, useRef, useState } from "react";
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

export interface SlidevRendererProps {
  src: string;
  title: string;
  currentSlide?: number;
  currentStep?: number;
  colorMode?: SlidevColorMode;
  interactive?: boolean;
  onBridgeReady?: (state: SlidevBridgeState) => void;
  onStateChange?: (state: SlidevBridgeState) => void;
  className?: string;
  ref?: React.RefObject<HTMLIFrameElement | null>;
}

export function SlidevRenderer({
  src,
  title,
  currentSlide = 1,
  currentStep = 0,
  colorMode = "auto",
  interactive = true,
  onBridgeReady,
  onStateChange,
  className = "",
  channelIdProp,
  nonceProp,
}: SlidevRendererProps & { channelIdProp?: string; nonceProp?: string }) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);

  const channel = useMemo(
    () => ({
      channelId:
        channelIdProp || `ms-${Math.random().toString(36).slice(2, 10)}`,
      nonce: nonceProp || Math.random().toString(36).slice(2, 14),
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
  ) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        protocol: "meetstack-slidev-bridge",
        version: "1.1.0",
        channelId: channel.channelId,
        nonce: channel.nonce,
        messageId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: "command",
        type,
        payload,
        timestamp: Date.now(),
      },
      "*",
    );
  };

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

      const snapshot = SlidevRuntimeStateSchema.safeParse(data.payload.state);
      if (!snapshot.success || data.revision === undefined) return;
      const state = { ...snapshot.data, revision: data.revision };

      if (data.type === "BRIDGE_READY") {
        setReady(true);
        onBridgeReady?.(state);
      } else if (data.type === "STATE_CHANGED" || data.type === "COMMAND_ACK") {
        onStateChange?.(state);
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [channel, onBridgeReady, onStateChange]);

  useEffect(() => {
    if (ready) {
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
  }, [ready, currentSlide, currentStep]);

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
