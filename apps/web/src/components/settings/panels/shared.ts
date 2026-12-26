export interface CombinedAuditRow {
  id: string;
  timestamp: string;
  actorId: string | null;
  actorName: string;
  category: string;
  target: string;
  scope: string;
  action: string;
  previousValue: string | null;
  newValue: string | null;
  reason: string | null;
  result: "success" | "failure";
}

export const ADMIN_HEADERS = {
  "Content-Type": "application/json",
};

export function readSettingsTab<T extends string>(
  allowed: readonly T[],
  fallback: T,
): T {
  if (typeof window === "undefined") return fallback;
  const value = new URL(window.location.href).searchParams.get("tab");
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function pushSettingsTab(tab: string): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  window.history.pushState({ settingsTab: tab }, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}
