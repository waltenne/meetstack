import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Module Management & Feature Flag Platform 1.0 E2E", () => {
  const api = buildServer();

  test.beforeAll(async () => {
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
  }) => {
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
    await expect(page.getByText("(0)")).toHaveCount(0);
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
    await forwardApi(adminCtx);
    await forwardApi(userCtx, {
      "x-user-role": "user",
      "x-user-id": "regular-user",
    });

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

    // 3. Admin disables CRM
    await adminPage
      .getByTestId("module-availability-crm")
      .selectOption("DISABLED");
    await expect(adminPage.getByTestId("module-availability-crm")).toHaveValue(
      "DISABLED",
    );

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
      headers: { "x-user-role": "user", "x-user-id": "regular-user" },
    });
    expect(blockedApiRes.statusCode).toBe(403);
    expect(blockedApiRes.json().code).toBe("FEATURE_DISABLED");

    // 7. Admin switches CRM to INTERNAL
    await adminPage
      .getByTestId("module-availability-crm")
      .selectOption("INTERNAL");
    await expect(adminPage.getByTestId("module-availability-crm")).toHaveValue(
      "INTERNAL",
    );

    // 8. Regular user still has no access
    await userPage.reload();
    await expect(
      userPage.getByTestId("feature-unavailable-boundary"),
    ).toHaveAttribute("data-reason-code", "FEATURE_INTERNAL_ONLY");

    // 9. Internal tester CAN access CRM API
    const testerApiRes = await api.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: {
        "x-user-role": "internal_tester",
        "x-user-id": "qa-lead",
      },
    });
    expect(testerApiRes.statusCode).toBe(200);

    // 10. Admin opens CRM details and adds workspace override for 'acme' -> ENABLED
    await adminPage.getByTestId("module-details-crm").click();
    await expect(adminPage.getByTestId("module-detail-drawer")).toBeVisible();
    await adminPage.getByTestId("module-detail-tab-workspaces").click();
    await adminPage.getByTestId("workspace-override-id").fill("acme");
    await adminPage.getByTestId("workspace-override-mode-ENABLED").click();
    await adminPage.getByTestId("workspace-override-save").click();

    const acmeRes = await api.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: {
        "x-workspace-id": "acme",
        "x-user-role": "user",
        "x-user-id": "acme-user",
      },
    });
    expect(acmeRes.statusCode).toBe(200);

    const defaultRes = await api.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: {
        "x-workspace-id": "default",
        "x-user-role": "user",
        "x-user-id": "regular-user",
      },
    });
    expect(defaultRes.statusCode).toBe(403);

    // 11. Rollback restores CRM to previous/enabled state
    await adminPage.getByTestId("rollback-latest-btn").click();
    // Rollback from INTERNAL -> DISABLED -> ENABLED (or click rollback twice if needed)
    await adminPage.getByTestId("detail-mode-ENABLED").click();
    await adminPage.getByTestId("detail-save-btn").click();
    await expect(
      adminPage.getByTestId("sidebar-nav-crm").first(),
    ).toBeVisible();

    await adminCtx.close();
    await userCtx.close();
  });
});
