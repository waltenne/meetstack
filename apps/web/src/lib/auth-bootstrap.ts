import type { PublicUser } from "@meetstack/contracts";
import { createRequestDeduplicator } from "@meetstack/realtime";

export type AuthBootstrapStatus =
  | "initializing"
  | "unauthenticated"
  | "authenticated"
  | "session_expired"
  | "server_unavailable";

export interface AuthBootstrapResult {
  status: AuthBootstrapStatus;
  user: PublicUser | null;
  csrfToken?: string;
  httpStatus?: number;
  error?: string;
}

const authDeduplicator = createRequestDeduplicator();
let hadAuthenticatedSession = false;
let currentIdentityKey: string | null = null;
let sessionEpoch = 0;

function getAuthKey(workspaceId = "default"): string {
  return `auth:me:${workspaceId}`;
}

/**
 * Centralized, deduplicated `/api/auth/me` bootstrap resolver.
 * Guarantees at most ONE in-flight `/api/auth/me` per bootstrap cycle.
 * Does NOT hide legitimate 401/404 responses or weaken IAM/CSRF/RBAC.
 */
export function resolveAuthSession(options?: {
  workspaceId?: string;
  force?: boolean;
  signal?: AbortSignal;
}): Promise<AuthBootstrapResult> {
  const workspaceId = options?.workspaceId ?? "default";
  const key = getAuthKey(workspaceId);
  if (options?.force) {
    authDeduplicator.invalidate(key);
  }
  const capturedEpoch = sessionEpoch;

  return authDeduplicator.run(key, async (): Promise<AuthBootstrapResult> => {
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
        signal: options?.signal,
      });

      if (capturedEpoch !== sessionEpoch) {
        return { status: "unauthenticated", user: null, httpStatus: res.status };
      }

      if (res.ok) {
        const data = (await res.json()) as {
          user?: PublicUser;
          csrfToken?: string;
        };
        const user = data.user ?? null;
        if (user) {
          hadAuthenticatedSession = true;
          currentIdentityKey = `${user.id}:${workspaceId}`;
          return {
            status: "authenticated",
            user,
            csrfToken:
              typeof data.csrfToken === "string" ? data.csrfToken : undefined,
            httpStatus: res.status,
          };
        }
        return {
          status: "unauthenticated",
          user: null,
          httpStatus: res.status,
        };
      }

      if (res.status === 401) {
        const status: AuthBootstrapStatus = hadAuthenticatedSession
          ? "session_expired"
          : "unauthenticated";
        currentIdentityKey = null;
        return {
          status,
          user: null,
          httpStatus: 401,
          error: status === "session_expired" ? "SESSION_EXPIRED" : "UNAUTHORIZED",
        };
      }

      return {
        status: "server_unavailable",
        user: null,
        httpStatus: res.status,
        error: `HTTP ${res.status}`,
      };
    } catch (err) {
      if (
        err &&
        typeof err === "object" &&
        (err as { name?: unknown }).name === "AbortError"
      ) {
        throw err;
      }
      return {
        status: "server_unavailable",
        user: null,
        error: err instanceof Error ? err.message : "NETWORK_UNAVAILABLE",
      };
    }
  });
}

/**
 * Invalidates in-flight auth bootstrap state and advances the session epoch.
 * Call on logout, identity change, or workspace switch.
 */
export function invalidateAuthSession(workspaceId?: string): void {
  sessionEpoch += 1;
  currentIdentityKey = null;
  if (workspaceId) {
    authDeduplicator.invalidate(getAuthKey(workspaceId));
  } else {
    hadAuthenticatedSession = false;
    authDeduplicator.clear();
  }
}

export function getCurrentIdentityKey(): string | null {
  return currentIdentityKey;
}

export function getSessionEpoch(): number {
  return sessionEpoch;
}
