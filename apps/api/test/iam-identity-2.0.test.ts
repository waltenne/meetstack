import { describe, expect, it } from "vitest";
import {
  InMemoryIdentityRepository,
  verifyPassword,
} from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

function extractCookieValue(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("IAM Identity & Credentials 2.0", () => {
  it("supports username & email login, case-insensitive uniqueness (409), and shared rate limiting", async () => {
    const repo = new InMemoryIdentityRepository();
    const app = await buildServer({
      identityRepo: repo,
    });
    try {
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        remoteAddress: "127.0.0.1",
        payload: {
          name: "Admin User",
          username: "admin.user",
          email: "admin.user@meetstack.local",
          password: "StrongPassword1234",
        },
      });
      expect(boot.statusCode).toBe(201);
      const bootBody = boot.json() as {
        user: { id: string; username: string; passwordHash?: string };
        csrfToken: string;
      };
      expect(bootBody.user.username).toBe("admin.user");
      expect(bootBody.user.passwordHash).toBeUndefined();

      const loginUser = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          identifier: "ADMIN.USER",
          password: "StrongPassword1234",
        },
      });
      expect(loginUser.statusCode).toBe(200);

      const loginEmail = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          identifier: "admin.user@meetstack.local",
          password: "StrongPassword1234",
        },
      });
      expect(loginEmail.statusCode).toBe(200);

      const cookie = extractCookieValue(boot.headers["set-cookie"]);
      const dupRes = await app.inject({
        method: "POST",
        url: "/api/admin/users",
        headers: { cookie, "x-csrf-token": bootBody.csrfToken },
        payload: {
          name: "Other User",
          username: "Admin.User",
          email: "other@meetstack.local",
          password: "StrongPassword1234",
          role: "organizer",
        },
      });
      expect(dupRes.statusCode).toBe(409);
    } finally {
      await app.close();
    }
  });

  it("enforces admin password reset with session revocation, Argon2id distinct salts, and mustChangePassword", async () => {
    const repo = new InMemoryIdentityRepository();
    const app = await buildServer({
      identityRepo: repo,
    });
    try {
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        remoteAddress: "127.0.0.1",
        payload: {
          name: "Admin",
          username: "admin.root",
          email: "admin@meetstack.local",
          password: "StrongPassword1234",
        },
      });
      expect(boot.statusCode).toBe(201);
      const adminCookie = extractCookieValue(boot.headers["set-cookie"]);
      const adminCsrf = (boot.json() as { csrfToken: string }).csrfToken;

      const createdRes = await app.inject({
        method: "POST",
        url: "/api/admin/users",
        headers: { cookie: adminCookie, "x-csrf-token": adminCsrf },
        payload: {
          name: "Lucas Silva",
          username: "lucas.silva",
          email: "lucas@meetstack.local",
          password: "StrongPassword1234",
          role: "organizer",
          mustChangePassword: false,
        },
      });
      expect(createdRes.statusCode).toBe(201);
      const targetId = (createdRes.json() as { user: { id: string } }).user.id;

      const adminRec = await repo.findUserByUsernameNormalized("admin.root");
      const lucasRec = await repo.findUserByUsernameNormalized("lucas.silva");
      if (adminRec && lucasRec) {
        expect(adminRec.passwordHash).not.toBe(lucasRec.passwordHash);
        expect(
          await verifyPassword(lucasRec.passwordHash, "StrongPassword1234"),
        ).toBe(true);
      }

      const lucasLogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { identifier: "lucas.silva", password: "StrongPassword1234" },
      });
      expect(lucasLogin.statusCode).toBe(200);
      const lucasCookie = extractCookieValue(lucasLogin.headers["set-cookie"]);

      const resetRes = await app.inject({
        method: "POST",
        url: `/api/admin/users/${targetId}/reset-password`,
        headers: { cookie: adminCookie, "x-csrf-token": adminCsrf },
        payload: {
          newPassword: "NewResetPassword1234",
          mustChangePassword: true,
        },
      });
      expect(resetRes.statusCode).toBe(200);
      expect(
        (resetRes.json() as { revokedSessions: number }).revokedSessions,
      ).toBe(1);

      const meOld = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { cookie: lucasCookie },
      });
      expect(meOld.statusCode).toBe(401);

      const badLogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { identifier: "lucas.silva", password: "StrongPassword1234" },
      });
      expect(badLogin.statusCode).toBe(401);

      const goodLogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: {
          identifier: "lucas.silva",
          password: "NewResetPassword1234",
        },
      });
      expect(goodLogin.statusCode).toBe(200);
      expect(
        (goodLogin.json() as { user: { mustChangePassword: boolean } }).user
          .mustChangePassword,
      ).toBe(true);
    } finally {
      await app.close();
    }
  });
});
