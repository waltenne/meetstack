import { randomUUID } from "node:crypto";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import { buildServer } from "../../apps/api/dist/server.js";
import { ModuleSettingsService } from "../../packages/core/dist/server.js";

export function engagementFixture() {
  let api: ReturnType<typeof buildServer>;
  const user = {
    name: "Engagement",
    email: "engagement@meetstack.test",
    password: randomUUID() + "Aa1!",
  };
  return {
    get server() {
      return api;
    },
    get credentials() {
      return user;
    },
    async start() {
      api = buildServer({
        corsOrigin: `http://localhost:${process.env.E2E_WEB_PORT || 5174}`,
        moduleSettingsService: new ModuleSettingsService(),
      });
      await api.ready();
      const response = await api.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          ...user,
          ...(process.env.MEETSTACK_BOOTSTRAP_TOKEN
            ? { bootstrapToken: process.env.MEETSTACK_BOOTSTRAP_TOKEN }
            : {}),
        },
      });
      expect(response.statusCode).toBe(201);
    },
    close: () => api.close(),
    async request(
      context: BrowserContext,
      method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
      url: string,
      payload?: unknown,
    ) {
      const cookies = await context.cookies();
      const identity = await api.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: {
          cookie: cookies
            .map(({ name, value }) => `${name}=${value}`)
            .join("; "),
        },
      });
      const identityBody = JSON.parse(identity.rawPayload.toString()) as {
        csrfToken?: string;
      };
      const response = await api.inject({
        method,
        url,
        headers: {
          cookie: cookies
            .map(({ name, value }) => `${name}=${value}`)
            .join("; "),
          origin: `http://localhost:${process.env.E2E_WEB_PORT || 5174}`,
          ...((method as string) === "GET" || (method as string) === "HEAD"
            ? {}
            : { "x-csrf-token": identityBody.csrfToken ?? "" }),
        },
        payload: payload as
          string | object | Buffer | NodeJS.ReadableStream | undefined,
      });
      return {
        status: () => response.statusCode,
        ok: () => response.statusCode >= 200 && response.statusCode < 300,
        json: async <T>() => JSON.parse(response.rawPayload.toString()) as T,
      };
    },
    async forward(context: BrowserContext) {
      // This fixture is MOCKED_FUNCTIONAL: HTTP and realtime fallback must
      // observe the same in-memory Fastify state. Do not let Socket.IO leak
      // to the Docker API, which would create a second state authority.
      await context.route("**/socket.io/**", (route) => route.abort());
      await context.route("**/api/**", async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const res = await api.inject({
          method: req.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
          url: url.pathname + url.search,
          headers: await req.allHeaders(),
          payload: req.postData() ?? undefined,
        });
        await route.fulfill({
          status: res.statusCode,
          headers: res.headers as Record<string, string>,
          body: res.rawPayload,
        });
      });
    },
    async login(page: Page) {
      const destination = page.url();
      const authGate = page.getByRole("button", {
        name: /Entrar na (minha )?conta|Sign in/i,
      });
      const identifierSelector =
        'input[autocomplete="username"]:visible, input[name="email"]:visible';
      // The app renders after navigation resolves, and lazy-loaded tools and
      // the engagement gate show a loading state first; decide how to log in
      // only after both settle.
      await page.locator("main").first().waitFor();
      await expect(
        page.getByText(/^(Loading|Carregando)(\.\.\.|…)$/),
      ).toHaveCount(0);
      if (
        (await page.locator(identifierSelector).count()) === 0 &&
        (await authGate.count()) > 0
      ) {
        await authGate.first().click();
      } else if ((await page.locator(identifierSelector).count()) === 0) {
        return;
      }
      await expect(
        page.getByText(/HTTP 401|Crie seu primeiro|Crie sua primeira/i),
      ).toHaveCount(0);
      const dialog = page.getByRole("dialog");
      const inDialog = (await dialog.count()) > 0 && (await dialog.isVisible());
      const loginForm = inDialog
        ? dialog.locator("form")
        : page
            .locator(identifierSelector)
            .last()
            .locator("xpath=ancestor::form");
      const emailInput = loginForm.locator(
        'input[autocomplete="username"], input[name="email"]',
      );
      const passwordInput = loginForm.locator(
        'input[type="password"], input[name="password"]',
      );
      const loginSubmit = loginForm.getByRole("button", {
        name: /^Entrar$|^Sign in$/i,
      });
      await expect(loginSubmit).toBeVisible();
      await emailInput.fill(user.email);
      await passwordInput.fill(user.password);
      await loginSubmit.click();
      await expect(emailInput).toHaveCount(0);
      await expect(page).toHaveURL(destination);
    },
  };
}
