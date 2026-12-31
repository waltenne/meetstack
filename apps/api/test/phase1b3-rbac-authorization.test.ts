import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { io as ioClient, type Socket } from "socket.io-client";
import {
  AuthorizationService,
  InMemoryIdentityRepository,
  InMemoryRbacRepository,
  SmtpPasswordResetMailer,
} from "@meetstack/core/server";
import { buildServer, resolveTrustProxy } from "../src/server.js";
import { classifyHttpRoute } from "../src/authorization-middleware.js";
import {
  extractZipSafely,
  ZipValidationError,
} from "../src/security/zip-guard.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
  loginTestUser,
} from "./helpers/auth-test-helper.js";

function buildStoredOrDeflatedZip(
  entries: Array<{
    name: string;
    data: Buffer;
    deflate?: boolean;
    spoofUncompressedSize?: number;
  }>,
): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, "utf8");
    const method = e.deflate ? 8 : 0;
    const compData = e.deflate ? deflateRawSync(e.data) : e.data;
    const uncompHeaderSize = e.spoofUncompressedSize ?? e.data.length;

    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(0, 14); // crc
    lfh.writeUInt32LE(compData.length, 18);
    lfh.writeUInt32LE(uncompHeaderSize, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    nameBuf.copy(lfh, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(0, 16);
    cd.writeUInt32LE(compData.length, 20);
    cd.writeUInt32LE(uncompHeaderSize, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localChunks.push(lfh, compData);
    centralChunks.push(cd);
    offset += lfh.length + compData.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

describe("Phase 1B.3 — RBAC, Authorization, Legacy Token Removal & 1B.2 Remediations", () => {
  it("enforces deny-by-default for anonymous users, forged headers (F-002), and removed MEETSTACK_ADMIN_TOKEN (F-011)", async () => {
    const prevToken = process.env.MEETSTACK_ADMIN_TOKEN;
    process.env.MEETSTACK_ADMIN_TOKEN = "legacy-static-secret-token";
    const app = buildServer();
    try {
      await bootstrapAdminSession(app);

      // Anonymous access denied across protected surfaces (CRM F-004, Quiz/WordCloud F-005, Admin, Roles, Settings)
      const protectedProbes: Array<{ method: "GET" | "POST"; url: string }> = [
        { method: "GET", url: "/api/crm/contacts" },
        { method: "GET", url: "/api/crm/contacts/export-csv" },
        { method: "GET", url: "/api/quizzes" },
        { method: "POST", url: "/api/quizzes" },
        { method: "GET", url: "/api/word-clouds" },
        { method: "POST", url: "/api/word-clouds" },
        { method: "GET", url: "/api/admin/users" },
        { method: "GET", url: "/api/admin/roles" },
        { method: "GET", url: "/api/admin/permissions" },
        { method: "GET", url: "/api/admin/modules" },
        { method: "GET", url: "/api/settings/audit" },
        { method: "GET", url: "/api/settings/preferences" },
        { method: "GET", url: "/api/mascot-racer/races" },
      ];

      for (const probe of protectedProbes) {
        // 1. Completely anonymous
        const anonRes = await app.inject({
          method: probe.method,
          url: probe.url,
        });
        expect(anonRes.statusCode, `${probe.method} ${probe.url} anon`).toBe(
          401,
        );

        // 2. Forged client headers (F-002)
        const forgedRes = await app.inject({
          method: probe.method,
          url: probe.url,
          headers: {
            "x-user-role": "admin",
            "x-user-id": "spoofed-admin",
            "x-workspace-id": "victim-ws",
            "x-internal-tester": "true",
          },
        });
        expect(
          forgedRes.statusCode,
          `${probe.method} ${probe.url} forged`,
        ).toBe(401);

        // 3. Legacy MEETSTACK_ADMIN_TOKEN Bearer (F-011 permanently removed)
        const legacyRes = await app.inject({
          method: probe.method,
          url: probe.url,
          headers: {
            authorization: "Bearer legacy-static-secret-token",
          },
        });
        expect(
          legacyRes.statusCode,
          `${probe.method} ${probe.url} legacy token`,
        ).toBe(401);
      }
    } finally {
      if (prevToken === undefined) delete process.env.MEETSTACK_ADMIN_TOKEN;
      else process.env.MEETSTACK_ADMIN_TOKEN = prevToken;
      await app.close();
    }
  });

  it("enforces RBAC matrix across all 5 system roles (ADMIN, ORGANIZER, HOST, MODERATOR, VIEWER)", async () => {
    const app = buildServer();
    try {
      const admin = await bootstrapAdminSession(app);
      const organizer = await createAndLoginRoleUser(app, admin, {
        name: "Org User",
        email: "organizer@meetstack.test",
        password: "OrgPassword#2026!",
        role: "organizer",
      });
      const host = await createAndLoginRoleUser(app, admin, {
        name: "Host User",
        email: "host@meetstack.test",
        password: "HostPassword#2026!",
        role: "host",
      });
      const moderator = await createAndLoginRoleUser(app, admin, {
        name: "Mod User",
        email: "moderator@meetstack.test",
        password: "ModPassword#2026!",
        role: "moderator",
      });
      const viewer = await createAndLoginRoleUser(app, admin, {
        name: "Viewer User",
        email: "viewer@meetstack.test",
        password: "ViewerPassword#2026!",
        role: "viewer",
      });

      // ADMIN can list roles and 25 permissions
      const created = await app.inject({
        method: "POST",
        url: "/api/quizzes",
        headers: { ...admin.headers, "x-workspace-id": "foreign" },
        payload: { title: "Private", createdBy: organizer.userId },
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toMatchObject({
        workspaceId: "default",
        createdBy: admin.userId,
      });
      expect(
        (
          await app.inject({
            url: `/api/quizzes/${created.json().id}`,
            headers: organizer.headers,
          })
        ).statusCode,
      ).toBe(403);
      for (const url of [
        "/api/auth/me/permissions?workspaceId=foreign",
        "/api/admin/workspaces/foreign/features",
      ]) {
        expect(
          (await app.inject({ url, headers: admin.headers })).statusCode,
        ).toBe(403);
      }

      const permsRes = await app.inject({
        method: "GET",
        url: "/api/admin/permissions",
        headers: admin.headers,
      });
      expect(permsRes.statusCode).toBe(200);
      expect(permsRes.json().permissions).toHaveLength(29);

      const rolesRes = await app.inject({
        method: "GET",
        url: "/api/admin/roles",
        headers: admin.headers,
      });
      expect(rolesRes.statusCode).toBe(200);
      expect(
        rolesRes.json().roles.map((r: { slug: string }) => r.slug),
      ).toEqual(
        expect.arrayContaining([
          "admin",
          "organizer",
          "host",
          "moderator",
          "viewer",
        ]),
      );

      // Non-admins cannot access IAM/roles/CRM/modules
      for (const nonAdmin of [organizer, host, moderator, viewer]) {
        const rolesDenied = await app.inject({
          method: "GET",
          url: "/api/admin/roles",
          headers: nonAdmin.headers,
        });
        expect(rolesDenied.statusCode).toBe(403);

        const crmDenied = await app.inject({
          method: "GET",
          url: "/api/crm/contacts",
          headers: nonAdmin.headers,
        });
        expect(crmDenied.statusCode).toBe(403);
      }

      // ORGANIZER can create quizzes and word clouds; HOST, MODERATOR, VIEWER cannot
      const orgQuiz = await app.inject({
        method: "POST",
        url: "/api/quizzes",
        headers: organizer.headers,
        payload: { title: "Org Quiz" },
      });
      expect(orgQuiz.statusCode).toBe(201);

      for (const denied of [host, moderator, viewer]) {
        const res = await app.inject({
          method: "POST",
          url: "/api/quizzes",
          headers: denied.headers,
          payload: { title: "Denied Quiz" },
        });
        expect(res.statusCode).toBe(403);
      }

      // VIEWER can read presentation sources (presentations.read) but cannot create decks
      const viewerSources = await app.inject({
        method: "GET",
        url: "/api/presentations/sources",
        headers: viewer.headers,
      });
      expect(viewerSources.statusCode).toBe(200);

      const viewerDeckCreate = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: viewer.headers,
        payload: {
          title: "Blocked Deck",
          slides: [{ title: "S1", content: "Hi" }],
        },
      });
      expect(viewerDeckCreate.statusCode).toBe(403);

      // Each user can inspect their own effective permissions
      const modPerms = await app.inject({
        method: "GET",
        url: "/api/auth/me/permissions",
        headers: moderator.headers,
      });
      expect(modPerms.statusCode).toBe(200);
      expect(modPerms.json().permissions).toContain("presentations.moderate");
      expect(modPerms.json().permissions).toContain("wordcloud.moderate");
      expect(modPerms.json().permissions).not.toContain("users.manage");
    } finally {
      await app.close();
    }
  });

  it("supports custom roles lifecycle, protects system roles, prevents privilege/self escalation, and enforces last-admin protection", async () => {
    const app = buildServer();
    try {
      const admin = await bootstrapAdminSession(app);
      const user = await createAndLoginRoleUser(app, admin, {
        name: "Delegated Role Manager",
        email: "role-mgr@meetstack.test",
        password: "RoleMgrPassword#2026!",
        role: "viewer",
      });

      // 1. Create custom role with delegated subset (roles.read + roles.manage + presentations.read)
      const createCustom = await app.inject({
        method: "POST",
        url: "/api/admin/roles",
        headers: admin.headers,
        payload: {
          slug: "event-curator",
          displayName: "Event Curator",
          description: "Custom role for testing",
          permissions: ["roles.read", "roles.manage", "presentations.read"],
        },
      });
      expect(createCustom.statusCode).toBe(201);
      const customRoleId = createCustom.json().role.id as string;

      // 2. Assign custom role to user
      const assignRes = await app.inject({
        method: "POST",
        url: `/api/admin/users/${user.userId}/roles`,
        headers: admin.headers,
        payload: { roleId: customRoleId },
      });
      expect(assignRes.statusCode).toBe(200);
      expect(assignRes.json().permissions).toContain("roles.manage");

      // 3. List users of custom role
      const roleUsersRes = await app.inject({
        method: "GET",
        url: `/api/admin/roles/${customRoleId}/users`,
        headers: admin.headers,
      });
      expect(roleUsersRes.statusCode).toBe(200);
      expect(roleUsersRes.json().users).toHaveLength(1);

      // 4. Delegated manager CANNOT create a role with permissions they don't hold (anti-privilege-escalation)
      const escalateRes = await app.inject({
        method: "POST",
        url: "/api/admin/roles",
        headers: user.headers,
        payload: {
          slug: "super-escalated",
          displayName: "Super Escalated",
          permissions: ["users.manage", "crm.manage"],
        },
      });
      expect(escalateRes.statusCode).toBe(403);
      expect(escalateRes.json().code).toBe("PRIVILEGE_ESCALATION_DENIED");

      // 5. Anti-self-escalation: actor cannot assign roles to themselves
      const selfEscalate = await app.inject({
        method: "POST",
        url: `/api/admin/users/${user.userId}/roles`,
        headers: user.headers,
        payload: { roleId: "admin" },
      });
      expect(selfEscalate.statusCode).toBe(403);
      expect(selfEscalate.json().code).toBe("SELF_ESCALATION_DENIED");

      // 6. System roles cannot be deleted or structurally modified; admin essential permissions protected
      const delSystem = await app.inject({
        method: "DELETE",
        url: "/api/admin/roles/admin",
        headers: admin.headers,
      });
      expect(delSystem.statusCode).toBe(403);
      expect(delSystem.json().code).toBe("SYSTEM_ROLE_PROTECTED");

      const stripAdminPerms = await app.inject({
        method: "PUT",
        url: "/api/admin/roles/admin/permissions",
        headers: admin.headers,
        payload: { permissions: ["presentations.read"] },
      });
      expect(stripAdminPerms.statusCode).toBe(403);
      expect(stripAdminPerms.json().code).toBe(
        "ADMIN_ESSENTIAL_PERMISSION_PROTECTED",
      );

      // 7. Update & delete custom role works cleanly
      const patchCustom = await app.inject({
        method: "PATCH",
        url: `/api/admin/roles/${customRoleId}`,
        headers: admin.headers,
        payload: { displayName: "Event Curator v2" },
      });
      expect(patchCustom.statusCode).toBe(200);
      expect(patchCustom.json().role.displayName).toBe("Event Curator v2");

      const delCustom = await app.inject({
        method: "DELETE",
        url: `/api/admin/roles/${customRoleId}`,
        headers: admin.headers,
      });
      expect(delCustom.statusCode).toBe(409);
      expect(delCustom.json().code).toBe("ROLE_IN_USE");

      const unassignCustom = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${user.userId}/roles/${customRoleId}`,
        headers: admin.headers,
      });
      expect(unassignCustom.statusCode).toBe(200);

      const deleteAfterUnassign = await app.inject({
        method: "DELETE",
        url: `/api/admin/roles/${customRoleId}`,
        headers: admin.headers,
      });
      expect(deleteAfterUnassign.statusCode).toBe(204);

      // After custom role deletion, user immediately loses roles.manage
      const postRevoke = await app.inject({
        method: "GET",
        url: "/api/admin/roles",
        headers: user.headers,
      });
      expect(postRevoke.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("enforces global mustChangePassword (including blocking hostToken bypass) while allowing me/change-password/logout", async () => {
    const app = buildServer();
    try {
      const admin = await bootstrapAdminSession(app);

      // Create a presentation deck + session with admin to obtain a real hostToken
      const deckRes = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Stage Deck",
          slides: [{ id: "s1", order: 0, title: "S1", content: "Hello" }],
        },
      });
      expect(deckRes.statusCode).toBe(201);
      const deck = deckRes.json() as { id: string; hostToken: string };
      const sessRes = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        headers: {
          ...admin.headers,
          authorization: `Bearer ${deck.hostToken}`,
        },
        payload: { deckId: deck.id },
      });
      expect(sessRes.statusCode).toBe(201);
      const { code, hostToken } = sessRes.json() as {
        code: string;
        hostToken: string;
      };

      // Create an organizer with mustChangePassword=true
      const forcedUser = await createAndLoginRoleUser(app, admin, {
        name: "Forced Change User",
        email: "forced@meetstack.test",
        password: "TempPassword#2026!",
        role: "organizer",
        mustChangePassword: true,
      });

      // Blocked on normal protected routes
      const quizBlocked = await app.inject({
        method: "GET",
        url: "/api/quizzes",
        headers: forcedUser.headers,
      });
      expect(quizBlocked.statusCode).toBe(403);
      expect(quizBlocked.json().code).toBe("PASSWORD_CHANGE_REQUIRED");

      // Blocked EVEN WHEN supplying a valid session hostToken! (Phase 1B.2 reservation)
      const hostBypassAttempt = await app.inject({
        method: "POST",
        url: `/api/presentations/${code}/blackout`,
        headers: {
          ...forcedUser.headers,
          authorization: `Bearer ${hostToken}`,
        },
        payload: { isBlackout: true },
      });
      expect(hostBypassAttempt.statusCode).toBe(403);
      expect(hostBypassAttempt.json().code).toBe("PASSWORD_CHANGE_REQUIRED");

      // Allowed: GET /api/auth/me
      const meRes = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: forcedUser.headers,
      });
      expect(meRes.statusCode).toBe(200);
      expect(meRes.json().user.mustChangePassword).toBe(true);

      // Allowed: POST /api/auth/change-password
      const changeRes = await app.inject({
        method: "POST",
        url: "/api/auth/change-password",
        headers: forcedUser.headers,
        payload: {
          currentPassword: "TempPassword#2026!",
          newPassword: "NewStrongPassword#2026!",
        },
      });
      expect(changeRes.statusCode).toBe(200);

      // Re-login with new password -> now allowed!
      const refreshed = await loginTestUser(
        app,
        "forced@meetstack.test",
        "NewStrongPassword#2026!",
      );
      const quizAllowed = await app.inject({
        method: "GET",
        url: "/api/quizzes",
        headers: refreshed.headers,
      });
      expect(quizAllowed.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("enforces Socket.IO authorization, blocks mustChangePassword sockets, and disconnects live sockets on role revocation", async () => {
    const app = buildServer();
    await app.listen({ port: 0, host: "127.0.0.1" });
    const addr = app.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;
    const sockets: Socket[] = [];

    try {
      const admin = await bootstrapAdminSession(app);
      const hostUser = await createAndLoginRoleUser(app, admin, {
        name: "Live Host",
        email: "live-host@meetstack.test",
        password: "LiveHostPassword#2026!",
        role: "host",
      });
      const lockedUser = await createAndLoginRoleUser(app, admin, {
        name: "Must Change Socket User",
        email: "socket-locked@meetstack.test",
        password: "TempSocketPass#2026!",
        role: "host",
        mustChangePassword: true,
      });

      const deckRes = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Socket Deck",
          slides: [{ id: "s1", order: 0, title: "S1", content: "Body" }],
        },
      });
      const deck = deckRes.json() as { id: string; hostToken: string };
      const sessRes = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        headers: {
          ...admin.headers,
          authorization: `Bearer ${deck.hostToken}`,
        },
        payload: { deckId: deck.id },
      });
      const { code, hostToken } = sessRes.json() as {
        code: string;
        hostToken: string;
      };

      const peer = await createAndLoginRoleUser(app, admin, {
        name: "Peer Host",
        email: "peer-host@meetstack.test",
        password: "PeerHostPassword#2026!",
        role: "host",
      });
      const url = `/api/presentations/${code}/admin`;
      const denied = await app.inject({ url, headers: peer.headers });
      expect(denied.statusCode).toBe(401);
      const allowed = await app.inject({
        url,
        headers: { ...hostUser.headers, authorization: `Bearer ${hostToken}` },
      });
      expect(allowed.statusCode).toBe(200);

      // A global host role alone cannot grant access to a private session.
      const otherDeck = await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        headers: admin.headers,
        payload: {
          title: "Second",
          slides: [{ id: "s2", order: 0, title: "Second" }],
        },
      });
      expect(otherDeck.statusCode).toBe(201);
      const other = await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        headers: {
          ...admin.headers,
          authorization: `Bearer ${otherDeck.json().hostToken}`,
        },
        payload: { deckId: otherDeck.json().id },
      });
      expect(other.statusCode).toBe(201);
      expect(other.json().code).not.toBe(code);
      const rejected = async (
        namespace: string,
        auth: Record<string, unknown>,
        cookie?: string,
      ) => {
        const client = ioClient(baseUrl + namespace, {
          transports: ["websocket"],
          reconnection: false,
          auth,
          extraHeaders: cookie ? { cookie } : undefined,
        });
        sockets.push(client);
        const result = await new Promise<string>((resolve) => {
          client.once("connect", () => resolve("connected"));
          client.once("connect_error", (error) => resolve(error.message));
        });
        expect(result).toMatch(/^Acesso à .*recusado$/);
      };
      await rejected(
        "/presentations",
        { code: other.json().code, role: "host", hostToken },
        hostUser.cookie,
      );
      await rejected("/presentations", {
        code,
        role: "host",
        hostToken: other.json().hostToken,
      });
      const draw = async () => {
        const response = await app.inject({
          method: "POST",
          url: "/api/raffle/sessions",
          headers: admin.headers,
          payload: { title: "Socket draw", maxWinnersPerDraw: 1 },
        });
        expect(response.statusCode).toBe(201);
        return response.json();
      };
      const a = await draw(),
        b = await draw();
      await rejected("/", {
        role: "host",
        code: b.code,
        hostToken: a.hostToken,
      });
      for (const namespace of ["/quiz", "/wordcloud"]) {
        await rejected(namespace, {
          role: "participant",
          sessionId: "missing",
        });
        await rejected(namespace, {
          role: "host",
          sessionId: "missing",
          participantToken: hostToken,
        });
      }

      const missingToken = ioClient(`${baseUrl}/presentations`, {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: { cookie: peer.cookie },
        auth: { code, role: "host" },
      });
      sockets.push(missingToken);
      await new Promise<void>((resolve, reject) => {
        missingToken.once("connect", () =>
          reject(new Error("Unexpected host access")),
        );
        missingToken.once("connect_error", (error) => {
          if (error.message === "Acesso à sessão recusado") resolve();
          else reject(error);
        });
      });

      // 1. Socket with mustChangePassword=true is rejected at handshake even with valid hostToken
      const blockedErr = await new Promise<Error | null>((resolve) => {
        const s = ioClient(`${baseUrl}/presentations`, {
          transports: ["websocket"],
          extraHeaders: { cookie: lockedUser.cookie },
          auth: { code, role: "host", hostToken },
        });
        sockets.push(s);
        s.on("connect", () => resolve(null));
        s.on("connect_error", (err) => resolve(err));
      });
      expect(blockedErr).not.toBeNull();

      // 2. Authenticated host connects cleanly
      const hostSocket = await new Promise<Socket>((resolve, reject) => {
        const s = ioClient(`${baseUrl}/presentations`, {
          transports: ["websocket"],
          extraHeaders: { cookie: hostUser.cookie },
          auth: { code, role: "host", hostToken },
        });
        sockets.push(s);
        s.on("connect", () => resolve(s));
        s.on("connect_error", (err) => reject(err));
      });
      expect(hostSocket.connected).toBe(true);

      // 3. When admin revokes host's role (demoting to viewer), the live socket is immediately disconnected!
      const disconnectedPromise = new Promise<string>((resolve) => {
        hostSocket.on("disconnect", (reason) => resolve(reason));
      });
      const demoteRes = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${hostUser.userId}/roles`,
        headers: admin.headers,
        payload: { roleIds: ["viewer"] },
      });
      expect(demoteRes.statusCode).toBe(200);

      const disconnectReason = await disconnectedPromise;
      expect(disconnectReason).toBeTruthy();
      expect(hostSocket.connected).toBe(false);

      // 4. Public audience participation without login remains fully functional
      const publicState = await app.inject({
        method: "GET",
        url: `/api/presentations/${code}/public`,
      });
      expect(publicState.statusCode).toBe(200);
    } finally {
      for (const s of sockets) s.disconnect();
      await app.close();
    }
  });

  it("validates Phase 1B.2 remediations: loopback trustProxy, streaming ZIP bomb defense, real SMTP test server, and ownership", async () => {
    // 1. trustProxy defaults strictly to loopback (prevents LAN X-Forwarded-For spoofing)
    expect(resolveTrustProxy(undefined)).toEqual(["127.0.0.1", "::1"]);
    expect(resolveTrustProxy("*")).toEqual(["127.0.0.1", "::1"]);
    expect(resolveTrustProxy("10.0.0.2, 172.18.0.5")).toEqual([
      "10.0.0.2",
      "172.18.0.5",
    ]);

    // 2. Streaming ZIP extraction blocks forged Central Directory size headers DURING decompression
    const bigPayload = Buffer.alloc(64 * 1024, "A"); // 64 KB
    const spoofedBomb = buildStoredOrDeflatedZip([
      {
        name: "dist/index.html",
        data: bigPayload,
        deflate: true,
        spoofUncompressedSize: 100, // lies in Central Directory!
      },
    ]);
    const dir = mkdtempSync(join(tmpdir(), "meetstack-zip-stream-"));
    try {
      await expect(
        extractZipSafely(spoofedBomb, dir, {
          maxEntries: 10,
          maxSingleFileBytes: 16 * 1024, // 16 KB real limit
          maxTotalUncompressedBytes: 32 * 1024,
          maxCompressionRatio: 1000,
        }),
      ).rejects.toThrow(ZipValidationError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    // 3. Real SMTP test server validation for SmtpPasswordResetMailer
    const receivedData: string[] = [];
    const smtpServer = createServer((socket) => {
      socket.write("220 meetstack-test-smtp ESMTP\r\n");
      let inData = false;
      socket.on("data", (chunk) => {
        const text = chunk.toString("utf8");
        receivedData.push(text);
        if (inData) {
          if (text.includes("\r\n.\r\n")) {
            inData = false;
            socket.write("250 2.0.0 Ok queued\r\n");
          }
          return;
        }
        if (text.startsWith("EHLO") || text.startsWith("HELO")) {
          socket.write("250-meetstack-test-smtp\r\n250 OK\r\n");
        } else if (text.startsWith("MAIL FROM") || text.startsWith("RCPT TO")) {
          socket.write("250 OK\r\n");
        } else if (text.startsWith("DATA")) {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (text.startsWith("QUIT")) {
          socket.write("221 Bye\r\n");
          socket.end();
        }
      });
    });

    await new Promise<void>((resolve) =>
      smtpServer.listen(0, "127.0.0.1", () => resolve()),
    );
    try {
      const addr = smtpServer.address();
      const smtpPort = typeof addr === "object" && addr ? addr.port : 0;
      const mailer = new SmtpPasswordResetMailer({
        host: "127.0.0.1",
        port: smtpPort,
        from: "noreply@meetstack.test",
      });
      await mailer.sendPasswordResetEmail({
        to: "user@meetstack.test",
        name: "Test User",
        resetUrl: "https://meetstack.example.com/reset-password?token=abc123",
        expiresInMinutes: 30,
      });
      const transcript = receivedData.join("");
      expect(transcript).toContain("RCPT TO:<user@meetstack.test>");
      expect(transcript).toContain("reset-password?token=3Dabc123");
    } finally {
      await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
    }

    // 4. Ownership / BOLA enforcement in AuthorizationService
    const idRepo = new InMemoryIdentityRepository();
    const rbacRepo = new InMemoryRbacRepository(idRepo);
    const authz = new AuthorizationService(rbacRepo);
    const orgUser = await idRepo.createUser({
      name: "Owner",
      username: "owner",
      usernameNormalized: "owner",
      email: "owner@meetstack.test",
      emailNormalized: "owner@meetstack.test",
      passwordHash: "hash",
      role: "organizer",
      status: "active",
      mustChangePassword: false,
    });
    const deniedOtherOwner = await authz.authorize({
      principal: {
        userId: orgUser.id,
        role: "organizer",
        status: "active",
        sessionId: "s1",
        sessionActive: true,
        mustChangePassword: false,
      },
      permission: "presentations.update",
      resourceOwnerId: "different-owner-id",
    });
    expect(deniedOtherOwner.allowed).toBe(false);
    expect(deniedOtherOwner.reason).toBe("OWNERSHIP_REQUIRED");

    // 5. Unclassified API routes deny-by-default
    const unknownPolicy = classifyHttpRoute("POST", "/api/unknown/internal-op");
    expect(unknownPolicy.accessClass).toBe("PERMISSION_REQUIRED");
    expect(unknownPolicy.permission).toBe("modules.manage");
  });
});
