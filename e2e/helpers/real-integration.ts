import { createHash, randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { expect } from "@playwright/test";
import type {
  APIRequestContext,
  Browser,
  BrowserContext,
  Page,
  PlaywrightWorkerArgs,
} from "@playwright/test";

type Playwright = PlaywrightWorkerArgs["playwright"];
type StorageState = NonNullable<
  Parameters<Browser["newContext"]>[0]
>["storageState"];

export const REAL_WEB_PORT = Number(process.env.E2E_WEB_PORT || 3100);
export const REAL_API_PORT = Number(process.env.E2E_API_PORT || 3102);
export const REAL_WEB_URL = `http://localhost:${REAL_WEB_PORT}`;
export const REAL_API_URL = `http://localhost:${REAL_API_PORT}`;
export const REAL_WEB_HEALTH_URL = `http://127.0.0.1:${REAL_WEB_PORT}`;
export const REAL_API_HEALTH_URL = `http://127.0.0.1:${REAL_API_PORT}`;
export const ADMIN_EMAIL = "r1-admin@example.test";
export const ADMIN_PASSWORD = "R1-Admin-password-2026!";
export const BOOTSTRAP_TOKEN =
  process.env.MEETSTACK_BOOTSTRAP_TOKEN || "r1-bootstrap-token";

export function uniqueSuffix(): string {
  return randomUUID().slice(0, 8);
}

export type CleanupRegistry = {
  add(cleanup: () => void | Promise<void>): void;
  run(): Promise<void>;
};

export function createCleanupRegistry(): CleanupRegistry {
  const cleanups: Array<() => void | Promise<void>> = [];
  return {
    add(cleanup) {
      cleanups.push(cleanup);
    },
    async run() {
      const errors: unknown[] = [];
      while (cleanups.length) {
        const fn = cleanups.pop()!;
        try {
          await fn();
        } catch (err) {
          errors.push(err);
        }
      }
      if (errors.length > 0) {
        throw errors[0];
      }
    },
  };
}

export async function assertRealInfrastructureReady(): Promise<void> {
  if (process.env.E2E_EXTERNAL_SERVERS !== "1") {
    throw new Error(
      "@real-integration requires E2E_EXTERNAL_SERVERS=1 against Docker Web 3100 / API 3102",
    );
  }
  const api = await fetch(`${REAL_API_HEALTH_URL}/health/ready`, {
    signal: AbortSignal.timeout(5000),
  });
  if (api.status !== 200) {
    throw new Error(
      `Real Docker API readiness failed at ${REAL_API_HEALTH_URL}/health/ready: HTTP ${api.status}`,
    );
  }
  const web = await fetch(`${REAL_WEB_HEALTH_URL}/`, {
    signal: AbortSignal.timeout(5000),
  });
  if (web.status !== 200) {
    throw new Error(
      `Real Docker Web readiness failed at ${REAL_WEB_HEALTH_URL}/: HTTP ${web.status}`,
    );
  }
}

export type Session = {
  api: APIRequestContext;
  storageState: StorageState;
  csrfToken: string;
  user: Record<string, unknown>;
  mutatingHeaders: () => Record<string, string>;
};

async function login(
  playwright: Playwright,
  email: string,
  password: string,
): Promise<Session> {
  const api = await playwright.request.newContext({ baseURL: REAL_API_URL });
  const response = await api.post("/api/auth/login", {
    data: { email, password },
  });
  expect(response.status(), `login for ${email}`).toBe(200);
  const body = (await response.json()) as {
    csrfToken: string;
    user: Record<string, unknown>;
  };
  const meRes = await api.get("/api/auth/me");
  expect(meRes.status(), `/api/auth/me for ${email}`).toBe(200);
  const meBody = (await meRes.json()) as {
    csrfToken?: string;
    user?: Record<string, unknown>;
  };
  const csrfToken = meBody.csrfToken || body.csrfToken;
  return {
    api,
    storageState: await api.storageState(),
    csrfToken,
    user: meBody.user || body.user,
    mutatingHeaders: () => ({
      "x-csrf-token": csrfToken,
      Origin: REAL_WEB_URL,
    }),
  };
}

const SESSION_CACHE_DIR =
  process.env.R2_SESSION_CACHE_DIR ||
  path.join(
    process.env.R2_EVIDENCE_DIR || "/tmp/meetstack-r2",
    "session-cache",
  );
mkdirSync(SESSION_CACHE_DIR, { recursive: true, mode: 0o700 });
chmodSync(SESSION_CACHE_DIR, 0o700);
const SESSION_ENV_HASH = createHash("sha256")
  .update(`${REAL_API_URL}|${REAL_WEB_URL}`)
  .digest("hex")
  .slice(0, 16);

function sessionCacheFile(role: string): string {
  return path.join(SESSION_CACHE_DIR, `${SESSION_ENV_HASH}-${role}.json`);
}

type CachedSessionEntry = {
  storageState: StorageState;
  csrfToken: string;
  user: Record<string, unknown>;
};

function readSessionCache(role: string): CachedSessionEntry | null {
  try {
    const file = sessionCacheFile(role);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as CachedSessionEntry;
  } catch {
    return null;
  }
}

function removeSessionCache(role: string): void {
  try {
    unlinkSync(sessionCacheFile(role));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

function writeSessionCache(role: string, entry: CachedSessionEntry): void {
  const file = sessionCacheFile(role);
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temporary, JSON.stringify(entry), {
    encoding: "utf8",
    mode: 0o600,
  });
  chmodSync(temporary, 0o600);
  renameSync(temporary, file);
  chmodSync(file, 0o600);
}

async function tryRestoreCachedSession(
  playwright: Playwright,
  cacheRole: string,
): Promise<Session | null> {
  const entry = readSessionCache(cacheRole);
  if (!entry) return null;
  const api = await playwright.request.newContext({
    baseURL: REAL_API_URL,
    storageState: entry.storageState,
  });
  const meRes = await api.get("/api/auth/me");
  if (meRes.status() === 200) {
    const meBody = (await meRes.json()) as {
      csrfToken?: string;
      user?: Record<string, unknown>;
    };
    const csrfToken = meBody.csrfToken || entry.csrfToken;
    return {
      api,
      storageState: entry.storageState,
      csrfToken,
      user: meBody.user || entry.user,
      mutatingHeaders: () => ({
        "x-csrf-token": csrfToken,
        Origin: REAL_WEB_URL,
      }),
    };
  }
  await api.dispose();
  removeSessionCache(cacheRole);
  return null;
}

export function invalidateCachedSession(
  role: "admin" | "organizer" | "viewer",
): void {
  removeSessionCache(role);
}

/**
 * Disposable environments keep module settings between runs; a previous spec
 * may have left the Slidev source disabled. Enable it idempotently.
 */
export async function ensureSlidevSourceEnabled(admin: Session): Promise<void> {
  const current = await admin.api.get(
    "/api/admin/modules/presentations/settings",
  );
  expect(current.ok(), "read presentations module settings").toBe(true);
  const { global } = (await current.json()) as {
    global: {
      settings: {
        sources: Record<string, { enabled: boolean }>;
        [key: string]: unknown;
      };
      version: number;
    };
  };
  if (global.settings.sources.slidev?.enabled) return;
  const updated = await admin.api.put(
    "/api/admin/modules/presentations/settings",
    {
      headers: admin.mutatingHeaders(),
      data: {
        settings: {
          ...global.settings,
          sources: {
            ...global.settings.sources,
            slidev: { enabled: true },
          },
        },
        reason: "Enable Slidev for runtime navigation validation",
        expectedVersion: global.version,
      },
    },
  );
  expect(updated.ok(), "enable Slidev source").toBe(true);
}

export async function ensureAdminSession(
  playwright: Playwright,
  options: { fresh?: boolean } = {},
): Promise<Session> {
  const cacheRole = "admin";
  if (options.fresh) removeSessionCache(cacheRole);
  const restored = await tryRestoreCachedSession(playwright, cacheRole);
  if (restored) return restored;

  const api = await playwright.request.newContext({ baseURL: REAL_API_URL });
  const loginRes = await api.post("/api/auth/login", {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (loginRes.status() === 401) {
    const bootstrap = await api.post("/api/auth/bootstrap", {
      data: {
        name: "R1 Admin",
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        bootstrapToken: BOOTSTRAP_TOKEN,
      },
    });
    expect([201, 409], "bootstrap must be idempotent").toContain(
      bootstrap.status(),
    );
    await api.dispose();
    const session = await login(playwright, ADMIN_EMAIL, ADMIN_PASSWORD);
    writeSessionCache(cacheRole, {
      storageState: session.storageState,
      csrfToken: session.csrfToken,
      user: session.user,
    });
    return session;
  }
  expect(loginRes.status(), `login for ${ADMIN_EMAIL}`).toBe(200);
  const body = (await loginRes.json()) as {
    csrfToken: string;
    user: Record<string, unknown>;
  };
  const meRes = await api.get("/api/auth/me");
  expect(meRes.status(), `/api/auth/me for ${ADMIN_EMAIL}`).toBe(200);
  const meBody = (await meRes.json()) as {
    csrfToken?: string;
    user?: Record<string, unknown>;
  };
  const csrfToken = meBody.csrfToken || body.csrfToken;
  const storageState = await api.storageState();
  const user = meBody.user || body.user;
  writeSessionCache(cacheRole, { storageState, csrfToken, user });
  return {
    api,
    storageState,
    csrfToken,
    user,
    mutatingHeaders: () => ({
      "x-csrf-token": csrfToken,
      Origin: REAL_WEB_URL,
    }),
  };
}

export async function createRoleSession(
  playwright: Playwright,
  adminSession: Session,
  role: "organizer" | "viewer",
  _cleanup = createCleanupRegistry(),
  options: { fresh?: boolean } = {},
): Promise<Session> {
  const cacheRole = role;
  if (options.fresh) removeSessionCache(cacheRole);
  const restored = await tryRestoreCachedSession(playwright, cacheRole);
  if (restored) return restored;

  const suffix = uniqueSuffix();
  const email = `r2-shared-${role}-${suffix}@example.test`;
  const password = `R2-${role}-Pass-${suffix}!`;
  const created = await adminSession.api.post("/api/admin/users", {
    headers: adminSession.mutatingHeaders(),
    data: {
      name: `R2 ${role} ${suffix}`,
      email,
      password,
      role,
      mustChangePassword: false,
    },
  });
  expect(created.status(), `createRoleSession(${role})`).toBe(201);
  const session = await login(playwright, email, password);
  writeSessionCache(cacheRole, {
    storageState: session.storageState,
    csrfToken: session.csrfToken,
    user: session.user,
  });
  return session;
}

export function authedBrowserContext(
  browser: Browser,
  storageState: StorageState,
): Promise<BrowserContext> {
  return browser.newContext({ baseURL: REAL_WEB_URL, storageState });
}

export function publicBrowserContext(
  browser: Browser,
): Promise<BrowserContext> {
  return browser.newContext({ baseURL: REAL_WEB_URL });
}

export type CapturedSocketEvent = {
  event: string;
  payload: unknown;
  raw: string;
  timestamp: number;
};

export function attachRealtimeProbe(page: Page) {
  const socketEvents: CapturedSocketEvent[] = [];
  const socketUrls: string[] = [];
  const polling: Array<{ type: string; url: string; status?: number }> = [];
  const domainHttpRequests: Array<{ method: string; url: string }> = [];
  const waiters: Array<{
    event: string;
    predicate?: (payload: unknown) => boolean;
    resolve: (ev: CapturedSocketEvent) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  page.on("websocket", (socket) => {
    socketUrls.push(socket.url());
    socket.on("framereceived", (frame) => {
      const payloadText =
        typeof frame.payload === "string"
          ? frame.payload
          : frame.payload.toString("utf8");
      if (!payloadText.startsWith("42")) return;
      try {
        const parsed = JSON.parse(payloadText.slice(2)) as [string, unknown];
        if (!Array.isArray(parsed) || typeof parsed[0] !== "string") return;
        const captured: CapturedSocketEvent = {
          event: parsed[0],
          payload: parsed[1],
          raw: payloadText,
          timestamp: Date.now(),
        };
        socketEvents.push(captured);
        for (const waiter of [...waiters]) {
          if (
            captured.event === waiter.event &&
            (!waiter.predicate || waiter.predicate(captured.payload))
          ) {
            clearTimeout(waiter.timer);
            waiters.splice(waiters.indexOf(waiter), 1);
            waiter.resolve(captured);
          }
        }
      } catch {
        // Ignore non-JSON Engine.IO frames
      }
    });
  });

  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("/socket.io/")) {
      polling.push({ type: "request", url });
    } else if (url.includes("/api/")) {
      domainHttpRequests.push({ method: request.method(), url });
    }
  });

  page.on("response", (response) => {
    if (response.url().includes("/socket.io/")) {
      polling.push({
        type: "response",
        url: response.url(),
        status: response.status(),
      });
    }
  });

  return {
    waitForSocketEvent(
      event: string,
      predicate?: (payload: unknown) => boolean,
      timeoutMs = 15000,
    ): Promise<CapturedSocketEvent> {
      const existing = socketEvents.find(
        (ev) => ev.event === event && (!predicate || predicate(ev.payload)),
      );
      if (existing) return Promise.resolve(existing);
      return new Promise<CapturedSocketEvent>((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((w) => w.timer === timer);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(
            new Error(
              `Timed out after ${timeoutMs}ms waiting for Socket.IO event "${event}". Received events: [${socketEvents.map((e) => e.event).join(", ")}]`,
            ),
          );
        }, timeoutMs);
        waiters.push({ event, predicate, resolve, timer });
      });
    },
    getTransportSummary() {
      return {
        socketUrls: [...socketUrls],
        socketEvents: [...socketEvents],
        socketFrames: socketEvents.map((e) => e.raw),
        polling: [...polling],
        domainHttpRequests: [...domainHttpRequests],
      };
    },
  };
}
