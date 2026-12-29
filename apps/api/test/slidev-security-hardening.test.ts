import vm from "node:vm";
import { afterEach, describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";
import { prepareSlidevRuntimeHtml } from "../src/security/slidev-runtime-html.js";

const apps: ReturnType<typeof buildServer>[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

async function bootstrapAdminWithSlidev(app: ReturnType<typeof buildServer>) {
  const boot = await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: {
      name: "Admin",
      email: "admin@slidev-sec.local",
      password: "admin-password-123",
    },
  });
  expect(boot.statusCode).toBe(201);
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: {
      email: "admin@slidev-sec.local",
      password: "admin-password-123",
    },
    headers: { authorization: `Bearer ${boot.json().csrfToken}` },
  });
  expect(login.statusCode).toBe(200);
  const cookie = login.headers["set-cookie"];
  const auth = {
    cookie: Array.isArray(cookie) ? cookie[0] : (cookie ?? ""),
    "x-csrf-token": login.json().csrfToken as string,
  };
  const current = (
    await app.inject({
      method: "GET",
      url: "/api/admin/modules/presentations/settings",
      headers: auth,
    })
  ).json();
  const settings = structuredClone(current.global.settings);
  settings.sources.slidev.enabled = true;
  const updated = await app.inject({
    method: "PUT",
    url: "/api/admin/modules/presentations/settings",
    headers: auth,
    payload: {
      settings,
      reason: "Enable slidev for SEC-01 tests",
      expectedVersion: current.global.version,
    },
  });
  expect(updated.statusCode).toBe(200);
  return auth;
}

describe("SEC-01: Slidev JSON import runtimeBaseUrl validation", () => {
  it("accepts relative paths, localhost, LAN, and HTTPS URLs", async () => {
    const app = buildServer();
    apps.push(app);
    const auth = await bootstrapAdminWithSlidev(app);

    const validUrls = [
      "/api/presentations/decks/abc/runtime/",
      "http://localhost:3030/",
      "http://192.168.1.50:3030/deck/",
      "https://slides.example.trycloudflare.com/",
    ];

    for (const runtimeBaseUrl of validUrls) {
      const res = await app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev",
        headers: auth,
        payload: {
          title: "Valid Slidev",
          slideCount: 2,
          runtimeBaseUrl,
        },
      });
      expect(res.statusCode, `Expected 201 for ${runtimeBaseUrl}`).toBe(201);
    }
  });

  it("rejects malformed URLs, non-http(s) schemes, embedded credentials, and traversal", async () => {
    const app = buildServer();
    apps.push(app);
    const auth = await bootstrapAdminWithSlidev(app);

    const invalidUrls = [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/passwd",
      "https://user:pass@evil.example.com/",
      "//evil.example.com/runtime/",
      "/api/../../etc/passwd",
      "not a valid url",
      "https://ok.example.com/\r\nX-Injected: 1",
    ];

    for (const runtimeBaseUrl of invalidUrls) {
      const res = await app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev",
        headers: auth,
        payload: {
          title: "Invalid Slidev",
          slideCount: 2,
          runtimeBaseUrl,
        },
      });
      expect(res.statusCode, `Expected 400 for ${runtimeBaseUrl}`).toBe(400);
      expect(res.json().code).toBe("INVALID_RUNTIME_URL");
    }
  });
});

describe("SEC-03: Isolated ephemeral storage polyfill", () => {
  it("injects into <head>, <HEAD>, and <head lang=en> and implements Web Storage API independently", () => {
    for (const headTag of ["<head>", "<HEAD>", '<head data-test="1">']) {
      const html = prepareSlidevRuntimeHtml(
        `<!doctype html><html>${headTag}<title>T</title></head><body></body></html>`,
        "/api/presentations/decks/1/runtime/",
      );
      expect(html).toContain(
        '<base href="/api/presentations/decks/1/runtime/">',
      );
      expect(html).toContain("slidev-wake-lock");
    }

    const html = prepareSlidevRuntimeHtml(
      "<html><head></head><body></body></html>",
      "/runtime/",
    );
    const lowerHtml = html.toLowerCase();
    const scriptStart = lowerHtml.indexOf("<script>");
    const scriptEnd = lowerHtml.indexOf("</script>", scriptStart + 8);
    expect(scriptStart).toBeGreaterThan(-1);
    expect(scriptEnd).toBeGreaterThan(scriptStart);
    const scriptBody = html.slice(scriptStart + 8, scriptEnd);

    // Simulate opaque origin where accessing window.localStorage/sessionStorage throws SecurityError
    const sandboxWindow: Record<string, unknown> = {};
    for (const name of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(sandboxWindow, name, {
        configurable: true,
        get() {
          const err = new Error("Access is denied for this document.");
          err.name = "SecurityError";
          throw err;
        },
      });
    }
    const context = vm.createContext({ window: sandboxWindow });
    vm.runInContext(scriptBody, context);

    const ls = sandboxWindow.localStorage as Storage;
    const ss = sandboxWindow.sessionStorage as Storage;

    expect(ls.getItem("slidev-wake-lock")).toBe("false");
    expect(ss.getItem("slidev-wake-lock")).toBeNull();

    ls.setItem("k1", "v1");
    ss.setItem("k1", "session-v1");
    expect(ls.getItem("k1")).toBe("v1");
    expect(ss.getItem("k1")).toBe("session-v1");
    expect(ls.length).toBe(2);
    expect(ss.length).toBe(1);
    expect(ls.key(0)).toBe("slidev-wake-lock");
    expect(ls.key(1)).toBe("k1");
    expect(ls.key(99)).toBeNull();

    ls.removeItem("k1");
    expect(ls.getItem("k1")).toBeNull();
    expect(ls.length).toBe(1);

    ls.clear();
    expect(ls.length).toBe(0);
    expect(ss.length).toBe(1);
  });
});

describe("Backward compatibility: legacy Slidev showAudienceQr normalization", () => {
  it("clears legacy showAudienceQr on Slidev decks without prepending a virtual QR slide, while preserving PDF decks", async () => {
    const { normalizePresentationDeck } = await import("@meetstack/contracts");
    const legacySlidev = normalizePresentationDeck({
      id: "legacy-slidev-1",
      title: "Manual do Churrasqueiro DevOps",
      author: "Host",
      source: "slidev",
      conversionStatus: "completed",
      offlineReady: true,
      targetDurationMinutes: 30,
      links: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      slides: [
        {
          id: "s1",
          order: 0,
          title: "Slide 1",
          content: "",
          visualType: "embed",
          sourceType: "slidev",
          externalEmbedUrl: "/api/presentations/decks/legacy-slidev-1/runtime/",
          showAudienceQr: true,
          steps: [],
        },
        {
          id: "s2",
          order: 1,
          title: "Slide 2",
          content: "",
          visualType: "embed",
          sourceType: "slidev",
          externalEmbedUrl: "/api/presentations/decks/legacy-slidev-1/runtime/",
          showAudienceQr: false,
          steps: [],
        },
      ],
    });

    expect(legacySlidev.slides).toHaveLength(3);
    expect(legacySlidev.slides[0]?.id).toBe("slide-0-qr");
    expect(legacySlidev.slides[0]?.showAudienceQr).toBe(true);
    expect(legacySlidev.slides[1]?.id).toBe("s1");
    expect(legacySlidev.slides[1]?.showAudienceQr).toBe(false);
    expect(legacySlidev.slides[2]?.id).toBe("s2");

    // Idempotency: normalizing again never duplicates slide-0-qr
    const normalizedTwice = normalizePresentationDeck(legacySlidev);
    expect(normalizedTwice.slides).toHaveLength(3);
    expect(normalizedTwice.slides[0]?.id).toBe("slide-0-qr");

    const pdfDeck = normalizePresentationDeck({
      id: "pdf-1",
      title: "PDF Deck",
      author: "Host",
      source: "pdf",
      conversionStatus: "completed",
      offlineReady: true,
      targetDurationMinutes: 30,
      links: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      slides: [
        {
          id: "p1",
          order: 0,
          title: "Page 1",
          content: "",
          visualType: "image",
          imageUrl: "/api/presentations/decks/pdf-1/slides/p1/image",
          steps: [],
        },
      ],
    });

    expect(pdfDeck.slides).toHaveLength(2);
    expect(pdfDeck.slides[0]?.id).toBe("slide-0-qr");
    expect(pdfDeck.slides[0]?.showAudienceQr).toBe(true);
  });
});
