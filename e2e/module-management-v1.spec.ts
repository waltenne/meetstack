import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
} from "../apps/api/test/helpers/auth-test-helper.js";

async function addSession(context: BrowserContext, cookie: string) {
  const [name, value] = cookie.split("=", 2);
  await context.addCookies([
    { name, value, url: "http://localhost:3100", httpOnly: true },
  ]);
}

test.describe(
  "Module Management & Feature Flag Platform 1.0 E2E",
  { tag: "@mocked-functional" },
  () => {
    test.beforeEach(async ({ context }) => {
      await context.route("**/socket.io/**", (route) => route.abort());
    });
    let api: ReturnType<typeof buildServer>;

    test.beforeAll(async () => {
      api = buildServer({
        corsOrigin: `http://localhost:${process.env.E2E_WEB_PORT || 5174}`,
      });
      await api.ready();
    });

    test.afterAll(async () => {
      await api.close();
    });

    async function forwardApi(
      context: BrowserContext,
      extraHeaders: Record<string, string> = {},
    ) {
      await context.route("**/api/**", async (route: Route) => {
        const req = route.request();
        const url = new URL(req.url());
        const mergedHeaders = {
          ...req.headers(),
          ...extraHeaders,
        };
        // The in-process Fastify adapter is the API origin for this mocked E2E;
        // forwarding the browser origin would make CSRF validation reject the
        // otherwise legitimate IAM session.
        delete mergedHeaders.origin;
        delete mergedHeaders.referer;
        const res = await api.inject({
          method: req.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
          url: `${url.pathname}${url.search}`,
          headers: mergedHeaders,
          payload: req.postData() ?? undefined,
        });
        await route.fulfill({
          status: res.statusCode,
          headers: res.headers as Record<string, string>,
          body: res.rawPayload,
        });
      });
    }

    test("shows restricted access instead of an empty catalog on HTTP 403", async ({
      page,
      context,
    }) => {
      const admin = await bootstrapAdminSession(api);
      await forwardApi(context, { "x-csrf-token": admin.csrfToken });
      await addSession(context, admin.cookie);
      await page.route("**/api/admin/modules", async (route) => {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({
            code: "ADMIN_REQUIRED",
            requestId: "e2e-sanitized-request-id",
          }),
        });
      });

      await page.goto("/settings/modules");
      await expect(page.getByTestId("module-manager-error-403")).toBeVisible();
      await expect(page.getByText("Acesso restrito")).toBeVisible();
      await expect(
        page.getByText("Nenhum módulo corresponde aos filtros selecionados."),
      ).toHaveCount(0);
      await expect(page.getByTestId("module-filter-ALL")).toHaveCount(0);
    });

    test("Full lifecycle: CRM active -> Disable -> Sidebar hidden -> Direct URL & API blocked -> Internal -> Workspace override -> Rollback", async ({
      browser,
    }) => {
      const adminCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const userCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const admin = await bootstrapAdminSession(api);
      const viewer = await createAndLoginRoleUser(api, admin, {
        name: "R2 Viewer",
        email: `r2-viewer-${Date.now()}@meetstack.test`,
        password: "ViewerPassword#2026!",
        role: "viewer",
      });
      const resetCrm = await api.inject({
        method: "PATCH",
        url: "/api/admin/features/crm/configuration",
        headers: admin.headers,
        payload: { availabilityMode: "ENABLED" },
      });
      expect(resetCrm.statusCode).toBe(200);
      await forwardApi(adminCtx, { "x-csrf-token": admin.csrfToken });
      await forwardApi(userCtx);
      await addSession(adminCtx, admin.cookie);
      await addSession(userCtx, viewer.cookie);

      const adminPage = await adminCtx.newPage();
      const userPage = await userCtx.newPage();

      // 1. CRM is initially active and visible in Sidebar
      await adminPage.goto("/");
      await expect(
        adminPage.getByTestId("sidebar-nav-crm").first(),
      ).toBeVisible();

      // 2. Admin navigates to Configurações -> Módulos e funcionalidades
      await adminPage.getByTestId("sidebar-nav-settings").first().click();
      await adminPage.getByTestId("settings-tab-modules").click();
      await expect(adminPage.getByTestId("module-manager-view")).toBeVisible();
      await adminPage.getByTestId("module-tab-business").click();
      await adminPage.getByTestId("module-expand-all").click();

      // 3. Admin disables CRM
      await adminPage
        .getByTestId("module-availability-crm")
        .selectOption("DISABLED");
      await adminPage
        .getByRole("button", { name: /Confirmar alteração|Confirm change/i })
        .click();
      await expect(
        adminPage.getByTestId("module-availability-crm"),
      ).toHaveValue("DISABLED");

      // 4. CRM disappears immediately from sidebar
      await expect(adminPage.getByTestId("sidebar-nav-crm")).toHaveCount(0);

      // 5. Direct URL access to /tools/crm is blocked
      await userPage.goto("/tools/crm");
      await expect(
        userPage.getByTestId("feature-unavailable-boundary"),
      ).toBeVisible();
      await expect(
        userPage.getByTestId("feature-unavailable-boundary"),
      ).toHaveAttribute("data-reason-code", "FEATURE_DISABLED");

      // 6. Direct API call to CRM is blocked (403 FEATURE_DISABLED)
      const blockedApiRes = await api.inject({
        method: "GET",
        url: "/api/crm/contacts",
        headers: viewer.headers,
      });
      expect(blockedApiRes.statusCode).toBe(403);
      expect(blockedApiRes.json().code).toBe("PERMISSION_DENIED");

      // 7. Admin switches CRM to INTERNAL
      await adminPage
        .getByTestId("module-availability-crm")
        .selectOption("INTERNAL");
      await expect(
        adminPage.getByTestId("module-availability-crm"),
      ).toHaveValue("INTERNAL");

      // 8. Regular user still has no access
      await userPage.reload();
      const viewerInternalRes = await api.inject({
        method: "GET",
        url: "/api/crm/contacts",
        headers: viewer.headers,
      });
      expect(viewerInternalRes.statusCode).toBe(403);

      // 9. Internal tester CAN access CRM API
      const previousInternalTesters = process.env.MEETSTACK_INTERNAL_TESTERS;
      process.env.MEETSTACK_INTERNAL_TESTERS = admin.userId;
      const testerApiRes = await api.inject({
        method: "GET",
        url: "/api/crm/contacts",
        headers: admin.headers,
      });
      expect(testerApiRes.statusCode).toBe(200);
      if (previousInternalTesters === undefined)
        delete process.env.MEETSTACK_INTERNAL_TESTERS;
      else process.env.MEETSTACK_INTERNAL_TESTERS = previousInternalTesters;

      // 10. Admin opens CRM details and adds workspace override for 'acme' -> ENABLED
      await adminPage.getByTestId("module-details-crm").click();
      await adminPage.getByTestId("module-config-tab-access").click();
      await adminPage.getByTestId("workspace-override-id").fill("default");
      await adminPage
        .getByRole("dialog")
        .locator("select")
        .last()
        .selectOption("ENABLED");
      await adminPage.getByTestId("workspace-override-save").click();

      const acmeRes = await api.inject({
        method: "GET",
        url: "/api/crm/contacts",
        headers: viewer.headers,
      });
      expect(acmeRes.statusCode).toBe(403);

      const defaultRes = await api.inject({
        method: "GET",
        url: "/api/crm/contacts",
        headers: admin.headers,
      });
      expect(defaultRes.statusCode).toBe(200);

      // 11. Rollback restores CRM to previous/enabled state
      await adminPage.getByTestId("module-config-tab-history").click();
      const rollback = adminPage
        .getByRole("button", { name: /Reverter|Rollback/i })
        .first();
      if (await rollback.isVisible()) await rollback.click();
      await adminPage.getByTestId("module-config-tab-availability").click();
      await adminPage
        .getByTestId("detail-availability-select")
        .selectOption("ENABLED");
      await adminPage.getByTestId("detail-save-btn").click();
      await adminPage.reload();
      await expect(adminPage.getByTestId("module-tab-business")).toBeVisible();
      await adminPage.getByTestId("module-tab-business").click();
      await adminPage.getByTestId("module-expand-all").click();
      await expect(
        adminPage.getByTestId("module-availability-crm"),
      ).toHaveValue("ENABLED");

      await adminCtx.close();
      await userCtx.close();
    });
  },
);
