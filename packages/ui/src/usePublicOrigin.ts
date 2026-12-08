import { useEffect, useState } from "react";

export interface PublicOriginState {
  origin: string;
  tunnelUrl: string | null;
  isTunnelActive: boolean;
  isPublic: boolean;
  loading: boolean;
}

let cachedTunnelUrl: string | null | undefined = undefined;
let cachedAt = 0;
let inflightPromise: Promise<string | null> | null = null;

async function fetchActiveTunnelUrl(): Promise<string | null> {
  const now = Date.now();
  if (cachedTunnelUrl !== undefined && now - cachedAt < 15_000) {
    return cachedTunnelUrl;
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/tunnel")
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as {
        tunnelUrl?: string | null;
        isPublic?: boolean;
      };
      const cleaned =
        typeof data?.tunnelUrl === "string" && data.tunnelUrl.trim()
          ? data.tunnelUrl.trim().replace(/\/+$/, "")
          : null;
      cachedTunnelUrl = cleaned;
      cachedAt = Date.now();
      return cleaned;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

/**
 * Resolves the canonical public origin for participant links and QR codes.
 * Always prefers the active Cloudflare Tunnel URL from `/api/tunnel` over `window.location.origin`.
 */
export function usePublicOrigin(): PublicOriginState {
  const fallbackOrigin =
    typeof window !== "undefined" ? window.location.origin : "";
  const [tunnelUrl, setTunnelUrl] = useState<string | null>(
    cachedTunnelUrl ?? null,
  );
  const [loading, setLoading] = useState<boolean>(
    cachedTunnelUrl === undefined,
  );

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const load = async (allowRetry: boolean) => {
      const url = await fetchActiveTunnelUrl();
      if (!active) return;
      setTunnelUrl(url);
      setLoading(false);
      // If cloudflared is still initializing, retry once after 3s
      if (!url && allowRetry) {
        retryTimer = setTimeout(() => {
          cachedTunnelUrl = undefined;
          void load(false);
        }, 3000);
      }
    };

    void load(true);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const origin = tunnelUrl || fallbackOrigin;
  const isLocal =
    !tunnelUrl &&
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname === "0.0.0.0" ||
      window.location.hostname.endsWith(".local"));

  return {
    origin,
    tunnelUrl,
    isTunnelActive: Boolean(tunnelUrl),
    isPublic: Boolean(tunnelUrl) || !isLocal,
    loading,
  };
}
