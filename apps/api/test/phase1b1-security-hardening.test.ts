import apiPackage from "../package.json" with { type: "json" };
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Writable } from "node:stream";
import fastify, { type FastifyRequest } from "fastify";
import { io as createSocketClient, type Socket } from "socket.io-client";
import {
  buildCorsOriginAllowlist,
  buildServer,
  FASTIFY_LOGGER_SERIALIZERS,
  LOGGER_REDACT_PATHS,
  redactSlidevRuntimeUrl,
} from "../src/server.js";
import { isHttpsRequest } from "../src/auth-middleware.js";
import { extractFeatureContext } from "../src/feature-guard.js";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";
import {
  assertSafePublicUrl,
  isPrivateOrReservedIp,
  safeFetchWithRedirectValidation,
} from "../src/security/ssrf-guard.js";
import {
  validateZipBuffer,
  ZipValidationError,
} from "../src/security/zip-guard.js";
import { PresentationEvents } from "@meetstack/contracts";

function buildSyntheticZip(
  entries: Array<{
    name: string;
    compressedSize?: number;
    uncompressedSize?: number;
    isSymlink?: boolean;
  }>,
): Buffer {
  const cdChunks: Buffer[] = [];
  let localOffset = 0;
  const localChunks: Buffer[] = [];

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const compSize = entry.compressedSize ?? 10;
    const uncompSize = entry.uncompressedSize ?? 10;
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(compSize, 18);
    localHeader.writeUInt32LE(uncompSize, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);
    localChunks.push(localHeader);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(entry.isSymlink ? (3 << 8) | 20 : 20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt32LE(compSize, 20);
    cd.writeUInt32LE(uncompSize, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    if (entry.isSymlink) {
      cd.writeUInt32LE((0xa1ff << 16) >>> 0, 38);
    }
    cd.writeUInt32LE(localOffset, 42);
    nameBuf.copy(cd, 46);
    cdChunks.push(cd);
    localOffset += localHeader.length;
  }

  const localBuf = Buffer.concat(localChunks);
  const cdBuf = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(localBuf.length, 16);

  return Buffer.concat([localBuf, cdBuf, eocd]);
}

describe("Phase 1B.1 — Security Hardening Regression & Negative Tests", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  it("does not trust an untrusted forwarded proto for cookies or HTTPS detection", async () => {
    delete process.env.PUBLIC_URL;
    const app = buildServer();
    await app.ready();
    const request = {
      protocol: "http",
      headers: { "x-forwarded-proto": "https" },
    } as unknown as FastifyRequest;
    expect(isHttpsRequest(request)).toBe(false);

    const response = await app.inject({
      method: "GET",
      url: "/health/live",
      remoteAddress: "203.0.113.10",
      headers: { "x-forwarded-proto": "https" },
    });
    expect(response.headers["strict-transport-security"]).toBeUndefined();

    await app.close();
  });

  it("only emits HSTS when the request protocol is HTTPS", async () => {
    delete process.env.PUBLIC_URL;
    const app = buildServer();
    await app.ready();
    const plain = await app.inject({ method: "GET", url: "/health/live" });
    expect(plain.headers["strict-transport-security"]).toBeUndefined();
    await app.close();

    process.env.PUBLIC_URL = "https://meetstack.example.test";
    const request = {
      protocol: "http",
      headers: {},
    } as unknown as FastifyRequest;
    expect(isHttpsRequest(request)).toBe(false);

    const httpsRequest = {
      protocol: "https",
      headers: { "x-forwarded-proto": "https" },
    } as unknown as FastifyRequest;
    expect(isHttpsRequest(httpsRequest)).toBe(true);
  });

  it("does not enable wildcard CORS in production", () => {
    process.env.NODE_ENV = "production";
    expect(buildCorsOriginAllowlist(true)).not.toBe("allow-all");
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe("F-001: Startup secret logging removal and Pino redaction", () => {
    it("does not contain [DEBUG1] or raw credential logging in apps/api/src/index.ts", () => {
      const src = readFileSync(
        resolve(import.meta.dirname, "../src/index.ts"),
        "utf8",
      );
      expect(src).not.toContain("[DEBUG1]");
      expect(src).not.toMatch(
        /console\.(log|error|warn)\([^)]*,\s*env\.(DATABASE_URL|REDIS_URL|S3_ACCESS_KEY_ID|S3_SECRET_ACCESS_KEY)/,
      );
    });

    it("configures Pino redaction paths for credentials and tokens", () => {
      expect(LOGGER_REDACT_PATHS).toContain("req.headers.authorization");
      expect(LOGGER_REDACT_PATHS).toContain("req.headers.cookie");
      expect(LOGGER_REDACT_PATHS).toContain("*.S3_SECRET_ACCESS_KEY");
      expect(LOGGER_REDACT_PATHS).toContain("*.DATABASE_URL");
    });

    it("redacts Slidev runtime capability segments in URLs", () => {
      const deckId = "11111111-1111-4111-8111-111111111111";
      const cap = "AbCdEf0123456789_-AbCdEf0123456789_-AbCdEf0";

      expect(
        redactSlidevRuntimeUrl(
          `/api/presentations/decks/${deckId}/runtime/${cap}/index.html`,
        ),
      ).toBe(
        `/api/presentations/decks/${deckId}/runtime/[REDACTED]/index.html`,
      );

      expect(
        redactSlidevRuntimeUrl(
          `/api/presentations/decks/${deckId}/runtime/${cap}/assets/app.js?v=1`,
        ),
      ).toBe(
        `/api/presentations/decks/${deckId}/runtime/[REDACTED]/assets/app.js?v=1`,
      );

      expect(
        redactSlidevRuntimeUrl(
          `/api/presentations/decks/${deckId}/runtime/${cap}`,
        ),
      ).toBe(`/api/presentations/decks/${deckId}/runtime/[REDACTED]`);

      expect(
        redactSlidevRuntimeUrl(
          `/api/presentations/decks/${deckId}/slides/slide-1/image`,
        ),
      ).toBe(`/api/presentations/decks/${deckId}/slides/slide-1/image`);

      expect(redactSlidevRuntimeUrl("/api/presentations/ABC123/public")).toBe(
        "/api/presentations/ABC123/public",
      );
      expect(redactSlidevRuntimeUrl(undefined)).toBeUndefined();
    });

    it("redacts Slidev runtime capability in Fastify request access logs", async () => {
      const chunks: string[] = [];
      const stream = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(chunk.toString());
          callback();
        },
      });
      const app = fastify({
        logger: {
          level: "info",
          redact: {
            paths: [...LOGGER_REDACT_PATHS],
            censor: "[REDACTED]",
          },
          serializers: FASTIFY_LOGGER_SERIALIZERS,
          stream,
        },
      });
      app.get(
        "/api/presentations/decks/:id/runtime/:capability/*",
        async () => ({
          ok: true,
        }),
      );

      try {
        const res = await app.inject({
          method: "GET",
          url: "/api/presentations/decks/11111111-1111-4111-8111-111111111111/runtime/secretCapToken12345678901234567890123456789/assets/app.js",
        });
        expect(res.statusCode).toBe(200);
      } finally {
        await app.close();
      }

      const logs = chunks.join("");
      expect(logs).toContain(
        "/api/presentations/decks/11111111-1111-4111-8111-111111111111/runtime/[REDACTED]/assets/app.js",
      );
      expect(logs).not.toContain("secretCapToken12345678901234567890123456789");
    });
  });

  describe("F-002 (partial): Feature guard rejects forged tester and production headers", () => {
    it("never grants internal_tester via x-internal-tester or x-user-role headers", () => {
      process.env.NODE_ENV = "development";
      const fakeReq = {
        headers: {
          "x-internal-tester": "true",
          "x-user-role": "internal_tester",
          "x-user-id": "attacker",
        },
      } as unknown as FastifyRequest;

      const ctx = extractFeatureContext(fakeReq);
      expect(ctx.isInternalTester).toBe(false);
      expect(ctx.role).toBe("user");
    });

    it("ignores x-user-role, x-user-id, and x-workspace-id in NODE_ENV=production", () => {
      process.env.NODE_ENV = "production";
      process.env.MEETSTACK_ADMIN_TOKEN = "prod-secret-token";
      const fakeReq = {
        headers: {
          "x-user-role": "admin",
          "x-user-id": "spoofed-admin",
          "x-workspace-id": "victim-workspace",
          "x-internal-tester": "true",
        },
      } as unknown as FastifyRequest;

      const ctx = extractFeatureContext(fakeReq);
      expect(ctx.role).toBe("user");
      expect(ctx.userId).toBe("anonymous");
      expect(ctx.workspaceId).toBe("default");
      expect(ctx.isInternalTester).toBe(false);
    });
  });

  describe("F-003: Real Socket.IO authorization for blackout, pointer, and poll_toggle", () => {
    it("rejects audience and forged stage sockets, allows verified host socket", async () => {
      const app = buildServer({ corsOrigin: "http://localhost:3000" });
      await app.listen({ port: 0, host: "127.0.0.1" });
      const addr = app.server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      const admin = await bootstrapAdminSession(app);

      const deckRes = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Socket Auth Deck",
          slides: [
            {
              id: "slide-1",
              order: 0,
              title: "Slide 1",
              content: "Content 1",
              notes: "Secret 1",
            },
            {
              id: "slide-2",
              order: 1,
              title: "Slide 2",
              content: "Content 2",
              notes: "Secret 2",
            },
          ],
        },
      });
      expect(deckRes.statusCode).toBe(201);
      const deck = deckRes.json() as { id: string; hostToken: string };

      const sessRes = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        payload: { deckId: deck.id },
        headers: {
          ...admin.headers,
          authorization: `Bearer ${deck.hostToken}`,
        },
      });
      expect(sessRes.statusCode).toBe(201);
      const session = sessRes.json() as { code: string; hostToken: string };

      const connect = (auth: Record<string, unknown>): Promise<Socket> =>
        new Promise((resolveSocket, rejectSocket) => {
          const s = createSocketClient(`${baseUrl}/presentations`, {
            auth,
            transports: ["websocket"],
            reconnection: false,
          });
          s.once("connect", () => resolveSocket(s));
          s.once("connect_error", rejectSocket);
        });

      const audience = await connect({ code: session.code, role: "audience" });
      const forgedStage = await connect({ code: session.code, role: "stage" });
      const host = await connect({
        code: session.code,
        role: "host",
        hostToken: session.hostToken,
      });

      let unexpectedBlackout = false;
      let unexpectedPointer = false;
      let unexpectedPoll = false;
      audience.on(PresentationEvents.BLACKOUT_TOGGLED, () => {
        unexpectedBlackout = true;
      });
      audience.on(PresentationEvents.POINTER, () => {
        unexpectedPointer = true;
      });
      audience.on(PresentationEvents.POLL_UPDATED, () => {
        unexpectedPoll = true;
      });

      const emitAck = (socket: Socket, event: string, payload: unknown) =>
        new Promise<Record<string, unknown>>((resolveAck) => {
          socket.emit(event, payload, (res: Record<string, unknown>) =>
            resolveAck(res),
          );
        });

      const audBlackout = await emitAck(audience, "presentation:blackout", {
        isBlackout: true,
      });
      expect(audBlackout.error).toBe("Host authorization required");

      const audPointer = await emitAck(audience, "presentation:pointer", {
        x: 50,
        y: 50,
        mode: "laser",
      });
      expect(audPointer.error).toBe("Host authorization required");

      const stagePoll = await emitAck(forgedStage, "presentation:poll_toggle", {
        open: true,
      });
      expect(stagePoll.error).toBe("Host authorization required");

      await new Promise((r) => setTimeout(r, 80));
      expect(unexpectedBlackout).toBe(false);
      expect(unexpectedPointer).toBe(false);
      expect(unexpectedPoll).toBe(false);

      // Verified host succeeds
      const hostBlackout = await emitAck(host, "presentation:blackout", {
        isBlackout: true,
      });
      expect(hostBlackout.ok).toBe(true);
      expect(hostBlackout.isBlackout).toBe(true);

      const hostPoll = await emitAck(host, "presentation:poll_toggle", {
        open: true,
      });
      expect(hostPoll.ok).toBe(true);

      audience.disconnect();
      forgedStage.disconnect();
      host.disconnect();
      await app.close();
    });
  });

  describe("F-007 & F-016: Public deck hides future slides; metrics protected; tela.jpg cache private", () => {
    it("filters future slides for audience and serves full deck to authorized host/stage", async () => {
      const app = buildServer();
      const admin = await bootstrapAdminSession(app);

      const deckRes = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Spoiler Free Deck",
          slides: [
            {
              id: "s0",
              order: 0,
              title: "Intro",
              content: "Slide 0",
              notes: "Note 0",
            },
            {
              id: "s1",
              order: 1,
              title: "Future 1",
              content: "Slide 1",
              notes: "Note 1",
            },
            {
              id: "s2",
              order: 2,
              title: "Future 2",
              content: "Slide 2",
              notes: "Note 2",
            },
          ],
        },
      });
      const deck = deckRes.json() as { id: string; hostToken: string };
      const sessRes = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        payload: { deckId: deck.id },
        headers: {
          ...admin.headers,
          authorization: `Bearer ${deck.hostToken}`,
        },
      });
      const { code, hostToken } = sessRes.json() as {
        code: string;
        hostToken: string;
      };

      // Audience gets only up to currentSlideIndex (0)
      const publicDeckRes = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/deck`,
      });
      expect(publicDeckRes.statusCode).toBe(200);
      const publicDeck = publicDeckRes.json() as {
        slides: Array<{ title: string; notes?: string }>;
      };
      expect(publicDeck.slides).toHaveLength(1);
      expect(publicDeck.slides[0].title).toBe("Intro");
      expect(publicDeck.slides[0].notes).toBeUndefined();

      // Stage deck without token is rejected
      const unauthStageRes = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/stage-deck`,
      });
      expect(unauthStageRes.statusCode).toBe(401);

      // Authorized host/stage gets full deck without speaker notes
      const authStageRes = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/deck`,
        headers: { Authorization: `Bearer ${hostToken}` },
      });
      expect(authStageRes.statusCode).toBe(200);
      const stageDeck = authStageRes.json() as {
        slides: Array<{ title: string; notes?: string }>;
      };
      expect(stageDeck.slides).toHaveLength(3);
      expect(stageDeck.slides.every((s) => s.notes === undefined)).toBe(true);

      // F-016: /metrics and /metrics.json require auth
      const unauthMetrics = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/metrics`,
      });
      expect(unauthMetrics.statusCode).toBe(401);

      const unauthMetricsJson = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/metrics.json`,
      });
      expect(unauthMetricsJson.statusCode).toBe(401);

      const hostMetrics = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/metrics`,
        headers: { Authorization: `Bearer ${hostToken}` },
      });
      expect(hostMetrics.statusCode).toBe(200);

      const adminMetrics = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/metrics.json`,
        headers: admin.headers,
      });
      expect(adminMetrics.statusCode).toBe(200);

      // F-003 HTTP: poll/toggle without token must fail
      const unauthPollToggle = await app.inject({
        method: "POST",
        url: `/api/presentations/${code}/poll/toggle`,
        payload: { open: true },
      });
      expect(unauthPollToggle.statusCode).toBe(401);

      await app.close();
    });
  });

  describe("F-009: Post-DNS SSRF protection and redirect validation", () => {
    it("blocks private IPv4, IPv6, IPv4-mapped IPv6, metadata, decimal and octal IPs", async () => {
      expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("::1")).toBe(true);
      expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
      expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
      expect(isPrivateOrReservedIp("100.64.0.1")).toBe(true);
      expect(isPrivateOrReservedIp("fc00::1")).toBe(true);
      expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
      expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);

      const blockedUrls = [
        "https://127.0.0.1/secret",
        "https://[::ffff:127.0.0.1]/secret",
        "https://169.254.169.254/latest/meta-data/",
        "https://2130706433/secret",
        "https://0177.0.0.1/secret",
        "https://localhost/admin",
        "http://docs.google.com/presentation/d/abc",
      ];
      for (const url of blockedUrls) {
        await expect(assertSafePublicUrl(url)).rejects.toThrow();
      }
    });

    it("blocks DNS rebinding resolving to private IP and redirects to private targets", async () => {
      await expect(
        assertSafePublicUrl("https://rebind.example.com/deck", {
          dnsResolver: async () => [{ address: "127.0.0.1", family: 4 }],
        }),
      ).rejects.toThrow("Endereço não permitido");

      await expect(
        safeFetchWithRedirectValidation(
          "https://public.example.com/start",
          {},
          {
            dnsResolver: async (host) =>
              host === "public.example.com"
                ? [{ address: "93.184.216.34", family: 4 }]
                : [{ address: "169.254.169.254", family: 4 }],
            fetchImpl: async () =>
              new Response(null, {
                status: 302,
                headers: {
                  location: "https://internal-meta.example.com/latest",
                },
              }),
          },
        ),
      ).rejects.toThrow("Endereço não permitido");
    });
  });

  describe("F-010: ZIP validation against Zip Slip, symlinks, entry floods, and zip bombs", () => {
    it("rejects Zip Slip path traversal, symlinks, excessive entries, and zip bomb ratio", () => {
      const zipSlip = buildSyntheticZip([{ name: "../../etc/passwd" }]);
      expect(() => validateZipBuffer(zipSlip, "/tmp/extract")).toThrow(
        ZipValidationError,
      );

      const symlinkZip = buildSyntheticZip([
        { name: "dist/link", isSymlink: true },
      ]);
      expect(() => validateZipBuffer(symlinkZip, "/tmp/extract")).toThrow(
        /Links simbólicos/,
      );

      const zipBomb = buildSyntheticZip([
        {
          name: "dist/huge.js",
          compressedSize: 1024,
          uncompressedSize: 20 * 1024 * 1024,
        },
      ]);
      expect(() => validateZipBuffer(zipBomb, "/tmp/extract")).toThrow(
        /zip bomb/i,
      );

      const tooMany = buildSyntheticZip(
        Array.from({ length: 12 }, (_, i) => ({ name: `dist/f${i}.txt` })),
      );
      expect(() =>
        validateZipBuffer(tooMany, "/tmp/extract", {
          maxEntries: 10,
          maxTotalUncompressedBytes: 10 * 1024 * 1024,
          maxSingleFileBytes: 1024 * 1024,
          maxCompressionRatio: 100,
        }),
      ).toThrow(/limite máximo/);

      const cleanZip = buildSyntheticZip([
        {
          name: "dist/index.html",
          compressedSize: 500,
          uncompressedSize: 1200,
        },
        { name: "manifest.json", compressedSize: 200, uncompressedSize: 400 },
      ]);
      expect(validateZipBuffer(cleanZip, "/tmp/extract")).toHaveLength(2);
    });
  });

  describe("F-011: Static MEETSTACK_ADMIN_TOKEN permanently removed in favor of IAM/RBAC", () => {
    it("rejects static MEETSTACK_ADMIN_TOKEN bearer on administrative endpoints", async () => {
      process.env.MEETSTACK_ADMIN_TOKEN = "very-long-configured-admin-token";
      const app = buildServer();
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/modules",
        headers: { authorization: "Bearer very-long-configured-admin-token" },
      });
      expect(res.statusCode).toBe(401);
      await app.close();
    });
  });

  describe("F-012, F-013, F-014, F-018: Health 503, Helmet CSP, CORS allowlist, and Rate Limit", () => {
    it("returns 503 on /health and /health/ready when degraded, while /health/live stays 200", async () => {
      const app = buildServer({
        dbHealthCheck: async () => false,
      });

      const live = await app.inject({ method: "GET", url: "/health/live" });
      expect(live.statusCode).toBe(200);

      const ready = await app.inject({ method: "GET", url: "/health/ready" });
      expect(ready.statusCode).toBe(503);
      expect(ready.json().status).toBe("degraded");

      const health = await app.inject({ method: "GET", url: "/health" });
      expect(health.statusCode).toBe(503);
      expect(health.json().status).toBe("degraded");
      expect(health.json().version).toBe(apiPackage.version);
      expect(typeof health.json().uptime).toBe("number");

      // F-013: Security headers
      expect(health.headers["content-security-policy"]).toContain(
        "default-src 'self'",
      );
      expect(health.headers["x-frame-options"]).toBe("SAMEORIGIN");
      expect(health.headers["x-content-type-options"]).toBe("nosniff");

      await app.close();
    });

    it("enforces CORS allowlist and rejects unauthorized origins (F-014)", async () => {
      const app = buildServer({
        corsOrigin: "http://localhost:3000,https://events.example.com",
      });

      const allowed = await app.inject({
        method: "GET",
        url: "/api/tools",
        headers: { origin: "http://localhost:3000" },
      });
      expect(allowed.headers["access-control-allow-origin"]).toBe(
        "http://localhost:3000",
      );

      const blocked = await app.inject({
        method: "GET",
        url: "/api/tools",
        headers: { origin: "https://evil.attacker.example" },
      });
      expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();

      await app.close();
    });

    it("enforces multi-origin CORS allowlist on Socket.IO handshake (F-014)", async () => {
      const app = buildServer({
        corsOrigin: "http://localhost:3000,http://localhost:5173",
      });
      await app.listen({ port: 0, host: "127.0.0.1" });
      const addr = app.server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const baseUrl = `http://127.0.0.1:${port}`;

      const admin = await bootstrapAdminSession(app);
      const deckRes = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Socket CORS Deck",
          slides: [{ id: "s0", order: 0, title: "S0", content: "C0" }],
        },
      });
      const deck = deckRes.json() as { id: string; hostToken: string };
      const sessRes = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        payload: { deckId: deck.id },
        headers: {
          ...admin.headers,
          authorization: `Bearer ${deck.hostToken}`,
        },
      });
      const session = sessRes.json() as { code: string };

      // Allowed second origin from comma-separated list connects
      const allowedSocket = await new Promise<Socket>(
        (resolveSocket, reject) => {
          const s = createSocketClient(`${baseUrl}/presentations`, {
            auth: { code: session.code, role: "audience" },
            extraHeaders: { origin: "http://localhost:5173" },
            transports: ["websocket"],
            reconnection: false,
          });
          s.once("connect", () => resolveSocket(s));
          s.once("connect_error", reject);
        },
      );
      allowedSocket.disconnect();

      // Unauthorized origin is rejected by allowRequest
      await expect(
        new Promise<void>((resolveOk, rejectErr) => {
          const s = createSocketClient(`${baseUrl}/presentations`, {
            auth: { code: session.code, role: "audience" },
            extraHeaders: { origin: "https://evil.attacker.example" },
            transports: ["websocket"],
            reconnection: false,
          });
          s.once("connect", () => {
            s.disconnect();
            resolveOk();
          });
          s.once("connect_error", (err) => {
            s.disconnect();
            rejectErr(err);
          });
        }),
      ).rejects.toThrow();

      await app.close();
    });

    it("returns 429 when global rate limit is exceeded (F-018)", async () => {
      process.env.RATE_LIMIT_MAX = "3";
      const app = buildServer();
      await app.ready();

      for (let i = 0; i < 3; i += 1) {
        const res = await app.inject({
          method: "GET",
          url: "/api/tools",
          remoteAddress: "203.0.113.10",
        });
        expect(res.statusCode).toBe(200);
      }
      const limited = await app.inject({
        method: "GET",
        url: "/api/tools",
        remoteAddress: "203.0.113.10",
      });
      expect(limited.statusCode).toBe(429);

      // /health/live remains exempt from rate limiting
      const live = await app.inject({
        method: "GET",
        url: "/health/live",
        remoteAddress: "203.0.113.10",
      });
      expect(live.statusCode).toBe(200);

      await app.close();
    });
  });
});
