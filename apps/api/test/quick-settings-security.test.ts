import { describe, expect, it } from "vitest";
import {
  UpdateUserPreferencesInputSchema,
  UserPreferencesSchema,
} from "@meetstack/contracts";
import { InMemoryIdentityRepository } from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

function extractCookieValue(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

describe("User Quick Settings API & Security", () => {
  it("validates and persists personal accentColor in /api/settings/preferences", async () => {
    const app = await buildServer({
      identityRepo: new InMemoryIdentityRepository(),
    });
    try {
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        remoteAddress: "127.0.0.1",
        payload: {
          name: "Prefs Admin",
          username: "prefs.admin",
          email: "prefs@meetstack.local",
          password: "StrongPassword1234",
        },
      });
      expect(boot.statusCode).toBe(201);
      const cookie = extractCookieValue(boot.headers["set-cookie"]);
      const csrfToken = (boot.json() as { csrfToken: string }).csrfToken;

      const validRes = await app.inject({
        method: "PATCH",
        url: "/api/settings/preferences",
        headers: { cookie, "x-csrf-token": csrfToken },
        payload: { accentColor: "#dc2626" },
      });
      expect(validRes.statusCode).toBe(200);
      const parsed = UserPreferencesSchema.parse(validRes.json());
      expect(parsed.accentColor).toBe("#dc2626");

      const invalidRes = await app.inject({
        method: "PATCH",
        url: "/api/settings/preferences",
        headers: { cookie, "x-csrf-token": csrfToken },
        payload: { accentColor: "not-a-hex" },
      });
      expect(invalidRes.statusCode).toBe(400);
      expect(
        UpdateUserPreferencesInputSchema.safeParse({ accentColor: null })
          .success,
      ).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("rejects role/privilege escalation on PATCH /api/auth/profile and enforces change-password rate limiting", async () => {
    const app = await buildServer({
      identityRepo: new InMemoryIdentityRepository(),
    });
    try {
      const boot = await app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        remoteAddress: "127.0.0.1",
        payload: {
          name: "Admin User",
          username: "admin.user",
          email: "admin@meetstack.local",
          password: "StrongPassword1234",
        },
      });
      expect(boot.statusCode).toBe(201);
      const cookie = extractCookieValue(boot.headers["set-cookie"]);
      const csrfToken = (boot.json() as { csrfToken: string }).csrfToken;

      const escalationRes = await app.inject({
        method: "PATCH",
        url: "/api/auth/profile",
        headers: {
          cookie,
          "x-csrf-token": csrfToken,
        },
        payload: { name: "Hacker", role: "admin" },
      });
      expect(escalationRes.statusCode).toBe(403);

      const profileRes = await app.inject({
        method: "PATCH",
        url: "/api/auth/profile",
        headers: {
          cookie,
          "x-csrf-token": csrfToken,
        },
        payload: { name: "Updated Admin" },
      });
      expect(profileRes.statusCode).toBe(200);
      expect((profileRes.json() as { user: { name: string } }).user.name).toBe(
        "Updated Admin",
      );

      for (let i = 0; i < 5; i++) {
        const failRes = await app.inject({
          method: "POST",
          url: "/api/auth/change-password",
          headers: {
            cookie,
            "x-csrf-token": csrfToken,
          },
          payload: {
            currentPassword: "WrongPassword123",
            newPassword: "NewStrongPassword1234",
          },
        });
        expect(failRes.statusCode).toBe(401);
      }

      const rateLimitedRes = await app.inject({
        method: "POST",
        url: "/api/auth/change-password",
        headers: {
          cookie,
          "x-csrf-token": csrfToken,
        },
        payload: {
          currentPassword: "StrongPassword1234",
          newPassword: "NewStrongPassword1234",
        },
      });
      expect(rateLimitedRes.statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
});
