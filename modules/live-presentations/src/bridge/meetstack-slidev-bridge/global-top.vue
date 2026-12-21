<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, watch } from "vue";
import { useDarkMode, useNav } from "@slidev/client";

const PROTOCOL = "meetstack-slidev-bridge";
const VERSION = "1.1.0";

const nav = useNav();
const dark = useDarkMode();

let channelId = "default";
let nonce = "";
let revision = 0;

function readQueryParams() {
  if (typeof window === "undefined") return;
  // Slidev rewrites the browser URL when the hash router starts.
  const initialUrl = performance.getEntriesByType("navigation")[0]?.name ?? window.location.href;
  const params = new URL(initialUrl).searchParams;
  channelId = params.get("ms_channel") || "default";
  nonce = params.get("ms_nonce") || "";
}

function getSnapshot() {
  return {
    currentSlide: nav.currentSlideNo.value,
    totalSlides: nav.total.value,
    currentStep: nav.clicks.value,
    initialStep: nav.clicksStart.value,
    totalSteps: nav.clicksTotal.value,
    hasNext: nav.hasNext.value,
    hasPrevious: nav.hasPrev.value,
    colorMode: dark.isDark.value ? "dark" : "light",
    revision,
  };
}

function postToHost(
  kind: "event",
  type: string,
  payload: Record<string, unknown>,
) {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(
    {
      protocol: PROTOCOL,
      version: VERSION,
      channelId,
      nonce,
      messageId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      type,
      payload,
      revision,
      timestamp: Date.now(),
    },
    "*",
  );
}

async function handleCommand(msg: Record<string, unknown>) {
  if (msg.protocol !== PROTOCOL || msg.version !== VERSION || msg.kind !== "command") return;
  if (msg.nonce !== nonce) return;
  if (channelId && msg.channelId !== channelId) return;

  const messageId = String(msg.messageId || "");
  const type = String(msg.type || "");
  const payload = (msg.payload as Record<string, unknown>) || {};

  try {
    switch (type) {
      case "PING":
      case "GET_STATE":
        break;
      case "NEXT_STEP":
        if (nav.clicks.value < nav.clicksTotal.value)
          await nav.go(nav.currentSlideNo.value, nav.clicks.value + 1);
        else await nav.next();
        break;
      case "PREVIOUS_STEP":
        if (nav.clicks.value > nav.clicksStart.value)
          await nav.go(nav.currentSlideNo.value, nav.clicks.value - 1);
        else await nav.prev();
        break;
      case "NEXT_SLIDE":
        await nav.nextSlide(true);
        break;
      case "PREVIOUS_SLIDE":
        await nav.prevSlide(true);
        break;
      case "FIRST_SLIDE":
        await nav.goFirst();
        break;
      case "LAST_SLIDE":
        await nav.goLast();
        break;
      case "GO_TO_SLIDE": {
        const slide = Number(payload.slide);
        if (Number.isFinite(slide) && slide >= 1) {
          await nav.go(slide, 0);
        }
        break;
      }
      case "GO_TO_STEP": {
        const slide = Number(payload.slide);
        const step = Number(payload.step ?? 0);
        if (Number.isFinite(slide) && slide >= 1) {
          await nav.go(slide, Math.max(0, step));
        }
        break;
      }
      case "SET_COLOR_MODE": {
        const mode = String(payload.colorMode || "auto");
        if (mode === "dark" && !dark.isDark.value) {
          dark.toggleDark();
        } else if (mode === "light" && dark.isDark.value) {
          dark.toggleDark();
        }
        break;
      }
      default:
        postToHost("event", "COMMAND_FAILED", {
          commandId: messageId,
          error: `Unsupported command: ${type}`,
        });
        return;
    }

    await nextTick();
    revision += 1;
    postToHost("event", "COMMAND_ACK", {
      commandId: messageId,
      state: getSnapshot(),
    });
  } catch (err) {
    postToHost("event", "COMMAND_FAILED", {
      commandId: messageId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

function onMessage(event: MessageEvent) {
  if (event.source !== window.parent || !event.data || typeof event.data !== "object") return;
  void handleCommand(event.data as Record<string, unknown>);
}

onMounted(() => {
  readQueryParams();
  window.addEventListener("message", onMessage);
  if (window.location.pathname.includes("/runtime") && nav.currentSlideNo.value < 1) {
    void nav.go(1);
  }
  postToHost("event", "BRIDGE_READY", {
    state: getSnapshot(),
  });
});

onUnmounted(() => {
  window.removeEventListener("message", onMessage);
});

watch(
  [nav.currentSlideNo, nav.clicks, nav.clicksStart, nav.clicksTotal, dark.isDark],
  () => {
    revision += 1;
    postToHost("event", "STATE_CHANGED", {
      state: getSnapshot(),
    });
  },
  { flush: "post" },
);
</script>

<template>
  <span data-meetstack-slidev-bridge="1.1.0" style="display: none" />
</template>
