import { useEffect, useState } from "react";

interface TunnelResponse {
  tunnelUrl?: string | null;
}

/**
 * Resolves the public origin for participant access, prioritizing an active
 * Cloudflare Tunnel URL from `/api/tunnel` over `window.location.origin`.
 */
export function usePublicOrigin(): string {
  const [tunnelOrigin, setTunnelOrigin] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetch("/api/tunnel")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TunnelResponse | null) => {
        if (isMounted && data?.tunnelUrl) {
          setTunnelOrigin(data.tunnelUrl.replace(/\/+$/, ""));
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  if (tunnelOrigin) {
    return tunnelOrigin;
  }

  return typeof window !== "undefined" ? window.location.origin : "";
}
