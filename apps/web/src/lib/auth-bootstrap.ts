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
const BOOTSTRAP_CACHE_TTL_MS = 2000;
const settledAuthCache = new Map<
  string,
  { result: AuthBootstrapResult; epoch: number; expiresAt: number }
>();
let hadAuthenticatedSession = false;
let currentIdentityKey: string | null = null;
let sessionEpoch = 0;

function getAuthKey(workspaceId = "default"): string {
  return `auth:me:${workspaceId}`;
}

function createAbortError(): Error {
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

function raceWithSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/**
 * Centralized, deduplicated `/api/auth/me` bootstrap resolver.
 * Guarantees at most ONE `/api/auth/me` per bootstrap cycle (in-flight and
 * short-TTL settled cache scoped by session epoch).
 * Does NOT hide legitimate 401/404 responses or weaken IAM/CSRF/RBAC.
 */
export function resolveAuthSession(options?: {
  workspaceId?: string;
  force?: boolean;
  signal?: AbortSignal;
}): Promise<AuthBootstrapResult> {
  if (options?.signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  const workspaceId = options?.workspaceId ?? "default";
  const key = getAuthKey(workspaceId);
  if (options?.force) {
    settledAuthCache.delete(key);
    authDeduplicator.invalidate(key);
  } else {
    const cached = settledAuthCache.get(key);
    if (
      cached &&
      cached.epoch === sessionEpoch &&
      Date.now() < cached.expiresAt
    ) {
      return raceWithSignal(Promise.resolve(cached.result), options?.signal);
    }
  }
  const capturedEpoch = sessionEpoch;

  const sharedPromise = authDeduplicator.run(
    key,
    async (): Promise<AuthBootstrapResult> => {
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (capturedEpoch !== sessionEpoch) {
          return {
            status: "unauthenticated",
            user: null,
            httpStatus: res.status,
          };
        }

        let result: AuthBootstrapResult;
        if (res.ok) {
          const data = (await res.json()) as {
            user?: PublicUser;
            csrfToken?: string;
          };
          const user = data.user ?? null;
          if (user) {
            hadAuthenticatedSession = true;
            currentIdentityKey = `${user.id}:${workspaceId}`;
            result = {
              status: "authenticated",
              user,
              csrfToken:
                typeof data.csrfToken === "string" ? data.csrfToken : undefined,
              httpStatus: res.status,
            };
          } else {
            result = {
              status: "unauthenticated",
              user: null,
              httpStatus: res.status,
            };
          }
        } else if (res.status === 401) {
          const status: AuthBootstrapStatus = hadAuthenticatedSession
            ? "session_expired"
            : "unauthenticated";
          currentIdentityKey = null;
          result = {
            status,
            user: null,
            httpStatus: 401,
            error:
              status === "session_expired" ? "SESSION_EXPIRED" : "UNAUTHORIZED",
          };
        } else {
          result = {
            status: "server_unavailable",
            user: null,
            httpStatus: res.status,
            error: `HTTP ${res.status}`,
          };
        }

        if (capturedEpoch === sessionEpoch) {
          settledAuthCache.set(key, {
            result,
            epoch: capturedEpoch,
            expiresAt: Date.now() + BOOTSTRAP_CACHE_TTL_MS,
          });
        }
        return result;
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          (err as { name?: unknown }).name === "AbortError"
        ) {
          throw err;
        }
        const result: AuthBootstrapResult = {
          status: "server_unavailable",
          user: null,
          error: err instanceof Error ? err.message : "NETWORK_UNAVAILABLE",
        };
        if (capturedEpoch === sessionEpoch) {
          settledAuthCache.set(key, {
            result,
            epoch: capturedEpoch,
            expiresAt: Date.now() + BOOTSTRAP_CACHE_TTL_MS,
          });
        }
        return result;
      }
    },
  );

  return raceWithSignal(sharedPromise, options?.signal);
}

/**
 * Invalidates in-flight auth bootstrap state and advances the session epoch.
 * Call on logout, identity change, or workspace switch.
 */
export function invalidateAuthSession(workspaceId?: string): void {
  sessionEpoch += 1;
  currentIdentityKey = null;
  if (workspaceId) {
    const key = getAuthKey(workspaceId);
    settledAuthCache.delete(key);
    authDeduplicator.invalidate(key);
  } else {
    hadAuthenticatedSession = false;
    settledAuthCache.clear();
    authDeduplicator.clear();
  }
}

export function getCurrentIdentityKey(): string | null {
  return currentIdentityKey;
}

export function getSessionEpoch(): number {
  return sessionEpoch;
}
