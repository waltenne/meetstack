import type { FastifyInstance } from "fastify";
import type { SystemRoleSlug } from "@meetstack/contracts";

export interface TestAuthSession {
  cookie: string;
  csrfToken: string;
  headers: Record<string, string>;
  userId: string;
  email: string;
  role: SystemRoleSlug;
}

function extractCookiePair(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (!first) return "";
  return first.split(";")[0] ?? "";
}

/**
 * Bootstraps the initial admin (if not yet bootstrapped) and logs in via IAM,
 * returning cookie + CSRF headers for authenticated API test calls.
 */
export async function bootstrapAdminSession(
  app: FastifyInstance,
  creds: {
    name: string;
    email: string;
    password: string;
    bootstrapToken?: string;
  } = {
    name: "Test Admin",
    email: "admin@meetstack.test",
    password: "AdminPassword#2026!",
  },
): Promise<TestAuthSession> {
  const statusRes = await app.inject({
    method: "GET",
    url: "/api/auth/bootstrap/status",
  });
  const status = statusRes.json() as {
    completed?: boolean;
    needsBootstrap?: boolean;
    requiresToken?: boolean;
  };
  if (status.needsBootstrap ?? !status.completed) {
    const bootRes = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: {
        ...creds,
        ...(status.requiresToken
          ? {
              bootstrapToken:
                creds.bootstrapToken ??
                process.env.MEETSTACK_BOOTSTRAP_TOKEN,
            }
          : {}),
      },
    });
    if (bootRes.statusCode !== 201 && bootRes.statusCode !== 409) {
      throw new Error(
        `Bootstrap failed (${bootRes.statusCode}): ${bootRes.body}`,
      );
    }
    if (bootRes.statusCode === 201) {
      const cookie = extractCookiePair(bootRes.headers["set-cookie"]);
      const body = bootRes.json() as {
        user: { id: string; email: string; role: SystemRoleSlug };
        csrfToken: string;
      };
      return {
        cookie,
        csrfToken: body.csrfToken,
        headers: {
          cookie,
          "x-csrf-token": body.csrfToken,
        },
        userId: body.user.id,
        email: body.user.email,
        role: body.user.role,
      };
    }
  }

  return loginTestUser(app, creds.email, creds.password);
}

export async function loginTestUser(
  app: FastifyInstance,
  email: string,
  password: string,
): Promise<TestAuthSession> {
  const loginRes = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email, password },
  });
  if (loginRes.statusCode !== 200) {
    throw new Error(
      `Login failed for ${email} (${loginRes.statusCode}): ${loginRes.body}`,
    );
  }
  const cookie = extractCookiePair(loginRes.headers["set-cookie"]);
  const body = loginRes.json() as {
    user: { id: string; email: string; role: SystemRoleSlug };
    csrfToken: string;
  };
  return {
    cookie,
    csrfToken: body.csrfToken,
    headers: {
      cookie,
      "x-csrf-token": body.csrfToken,
    },
    userId: body.user.id,
    email: body.user.email,
    role: body.user.role,
  };
}

export async function createAndLoginRoleUser(
  app: FastifyInstance,
  admin: TestAuthSession,
  input: {
    name: string;
    email: string;
    password: string;
    role: SystemRoleSlug;
    mustChangePassword?: boolean;
  },
): Promise<TestAuthSession> {
  const createRes = await app.inject({
    method: "POST",
    url: "/api/admin/users",
    headers: admin.headers,
    payload: {
      name: input.name,
      email: input.email,
      password: input.password,
      role: input.role,
      mustChangePassword: input.mustChangePassword ?? false,
    },
  });
  if (createRes.statusCode !== 201) {
    throw new Error(
      `Create user failed (${createRes.statusCode}): ${createRes.body}`,
    );
  }
  return loginTestUser(app, input.email, input.password);
}
