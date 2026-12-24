import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { ensureAdminSession } from "./helpers/real-integration";

const SCREENSHOTS_DIR = path.resolve(
  process.cwd(),
  "artifacts/settings-iam-closure",
);
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const API_BASE =
  process.env.E2E_API_URL ||
  `http://localhost:${process.env.E2E_API_PORT || (process.env.E2E_EXTERNAL_SERVERS === "1" ? 3102 : 3101)}`;
const WEB_BASE =
  process.env.E2E_BASE_URL ||
  `http://localhost:${process.env.E2E_WEB_PORT || (process.env.E2E_EXTERNAL_SERVERS === "1" ? 3100 : 5174)}`;
const WEB_ORIGIN = new URL(WEB_BASE).origin;
const BOOTSTRAP_TOKEN =
  process.env.MEETSTACK_BOOTSTRAP_TOKEN || "closure-bootstrap-token-123456";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || "r1-admin@example.test";
const ADMIN_PASSWORD =
  process.env.E2E_ADMIN_PASSWORD || "R1-Admin-password-2026!";

test.describe("Settings & IAM Integration Closure (Scenarios A-D)", () => {
  test("Scenarios A, B, C, D + 9 screenshots", async ({
    browser,
    page: defaultPage,
    playwright,
  }) => {
    test.setTimeout(60000);
    let page = defaultPage;
    let adminCsrfToken: string;
    let adminContext: Awaited<ReturnType<typeof browser.newContext>> | null =
      null;
    let adminSession: Awaited<ReturnType<typeof ensureAdminSession>> | null =
      null;

    try {
      if (process.env.E2E_EXTERNAL_SERVERS === "1") {
        // Reuse the cached real-integration admin session to avoid triggering
        // login rate limits (HTTP 429) during full E2E campaigns.
        adminSession = await ensureAdminSession(playwright);
        adminCsrfToken = adminSession.csrfToken;
        adminContext = await browser.newContext({
          viewport: { width: 1440, height: 900 },
          storageState: adminSession.storageState,
        });
        page = await adminContext.newPage();
      } else {
        // 1. Bootstrap ADMIN if needed
        const statusRes = await page.request.get(
          `${API_BASE}/api/auth/bootstrap/status`,
        );
        expect(statusRes.ok()).toBeTruthy();
        const statusJson = (await statusRes.json()) as {
          needsBootstrap: boolean;
        };
        if (statusJson.needsBootstrap) {
          const bootRes = await page.request.post(
            `${API_BASE}/api/auth/bootstrap`,
            {
              data: {
                name: "Admin Closure",
                email: ADMIN_EMAIL,
                password: ADMIN_PASSWORD,
                bootstrapToken: BOOTSTRAP_TOKEN,
              },
            },
          );
          expect(bootRes.ok()).toBeTruthy();
        }

        // Scenario A — Login as ADMIN and open Settings
        await page.setViewportSize({ width: 1440, height: 900 });
        const loginRes = await page.request.post(`${API_BASE}/api/auth/login`, {
          data: {
            email: ADMIN_EMAIL,
            password: ADMIN_PASSWORD,
          },
        });
        expect(loginRes.ok()).toBeTruthy();
        const adminLoginJson = (await loginRes.json()) as {
          csrfToken?: string;
        };
        adminCsrfToken = adminLoginJson.csrfToken ?? "";
      }

      await page.goto(`${WEB_BASE}/settings`);
      await expect(page.getByTestId("settings-nav-users")).toBeVisible({
        timeout: 15000,
      });
      await expect(page.getByTestId("settings-nav-roles")).toBeVisible();
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "01-settings-menu-admin.png"),
        fullPage: true,
      });

      // Open Users
      await page.getByTestId("settings-nav-users").click();
      await expect(page.getByTestId("settings-users-panel")).toBeVisible({
        timeout: 10000,
      });
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "02-users-list.png"),
        fullPage: true,
      });

      // Open Create User modal
      await page.getByTestId("users-create-btn").click();
      await expect(page.locator('[role="dialog"] form')).toBeVisible();
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "03-user-create.png"),
        fullPage: true,
      });
      // Close modal
      await page.keyboard.press("Escape");
      await expect(page.locator('[role="dialog"] form')).toBeHidden();

      // Open Roles
      await page.getByTestId("settings-nav-roles").click();
      await expect(page.getByTestId("settings-roles-panel")).toBeVisible({
        timeout: 10000,
      });
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "04-roles-list.png"),
        fullPage: true,
      });

      // Scenario B — Create custom role "Mestre de cerimônias"
      await page.getByTestId("roles-create-btn").click();
      await expect(page.getByTestId("role-editor-view")).toBeVisible({
        timeout: 10000,
      });
      const runId = Date.now();
      const customRoleName = `Mestre-${runId}`;
      const syntheticEmail = `mc-closure-${runId}@meetstack.local`;
      await page
        .locator('input[placeholder*="Mestre de Cerimônias"]')
        .fill(customRoleName);
      await page
        .locator("textarea")
        .fill("Apresentações, sorteios e quizzes ao vivo.");
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "05-role-create-custom.png"),
        fullPage: true,
      });
      await page
        .getByTestId("role-editor-view")
        .getByRole("button", { name: /Continuar|Continue/i })
        .click();

      // Select the exact permissions exercised by the scenario.
      for (const permission of [
        "presentations.create",
        "presentations.read",
        "raffle.manage",
        "quiz.create",
      ]) {
        await page
          .getByTestId("role-editor-view")
          .locator("label")
          .filter({ hasText: permission })
          .getByRole("checkbox")
          .check();
      }
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "06-permission-editor.png"),
        fullPage: true,
      });

      // Advance to review step and save custom role
      await page.getByTestId("role-editor-review-btn").click();
      await page
        .getByTestId("role-editor-view")
        .getByRole("button", { name: /Salvar alterações|Save/i })
        .last()
        .click();
      // Confirm dialog if shown
      const confirmBtn = page.locator('[role="dialog"] button', {
        hasText: /Confirmar|Salvar/i,
      });
      if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmBtn.click();
      }

      await expect(page.getByTestId("settings-roles-panel")).toBeVisible({
        timeout: 10000,
      });
      await page.reload();
      await expect(page.getByTestId("settings-roles-panel")).toBeVisible({
        timeout: 10000,
      });
      const roleSearch = page.getByPlaceholder(/Buscar perfis|Search roles/i);
      if (await roleSearch.isVisible({ timeout: 2000 }).catch(() => false)) {
        await roleSearch.fill(customRoleName);
      }
      await expect(page.getByText(customRoleName).first()).toBeVisible({
        timeout: 10000,
      });

      // Scenario C — Create synthetic user & assign "Mestre de cerimônias"
      await page.getByTestId("settings-nav-users").click();
      await expect(page.getByTestId("settings-users-panel")).toBeVisible({
        timeout: 10000,
      });
      await page.getByTestId("users-create-btn").click();
      const dialog = page.locator('[role="dialog"]');
      await dialog.locator("input").first().fill("MC Sintético");
      await dialog.locator('input[type="email"]').fill(syntheticEmail);
      await dialog
        .locator('input[type="password"]')
        .fill("McClosurePassword123!");
      const roleSelect = dialog.locator("select");
      const customOption = await roleSelect
        .locator("option", { hasText: customRoleName })
        .getAttribute("value");
      expect(customOption).toBeTruthy();
      await roleSelect.selectOption(customOption!);
      const mustChangeCheckbox = dialog.locator('input[type="checkbox"]');
      if (await mustChangeCheckbox.isChecked()) {
        await mustChangeCheckbox.uncheck();
      }
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "07-role-assignment.png"),
        fullPage: true,
      });
      await dialog.locator('button[type="submit"]').click();
      await expect(page.getByText(syntheticEmail).first()).toBeVisible({
        timeout: 10000,
      });

      // Mobile screenshot of Settings/Users
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${WEB_BASE}/settings`);
      await expect(page.getByTestId("settings-workspace")).toBeVisible({
        timeout: 10000,
      });
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, "09-mobile-settings-iam.png"),
        fullPage: true,
      });

      // Login as synthetic user in an isolated browser context
      const mcContext = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const mcPage = await mcContext.newPage();
      const mcLoginRes = await mcPage.request.post(
        `${API_BASE}/api/auth/login`,
        {
          data: {
            email: syntheticEmail,
            password: "McClosurePassword123!",
          },
        },
      );
      expect(
        mcLoginRes.status(),
        `MC login failed: ${await mcLoginRes.text()}`,
      ).toBe(200);
      const mcLoginJson = (await mcLoginRes.json()) as { csrfToken?: string };
      const mcCsrf =
        mcLoginJson.csrfToken ??
        (await mcContext.cookies()).find((c) => c.name.includes("csrf"))
          ?.value ??
        "";

      await mcPage.goto(`${WEB_BASE}/`);
      await expect(mcPage.getByRole("main").first()).toBeVisible();
      await mcPage.screenshot({
        path: path.join(SCREENSHOTS_DIR, "08-custom-user-workspace.png"),
        fullPage: true,
      });

      // Positive: allowed operation (create raffle)
      const allowedRaffle = await mcPage.request.post(
        `${API_BASE}/api/sessions`,
        {
          data: { toolId: "live-raffle", title: "Sorteio MC" },
          headers: {
            "x-csrf-token": mcCsrf,
            Origin: WEB_ORIGIN,
          },
        },
      );
      expect(allowedRaffle.status()).toBe(201);

      // Negative: unauthorized admin route rejected server-side with 403
      const deniedUsers = await mcPage.request.get(
        `${API_BASE}/api/admin/users`,
      );
      expect(deniedUsers.status()).toBe(403);

      // Scenario D — Live revocation without restart: ADMIN removes raffle.manage
      const rolesRes = await page.request.get(`${API_BASE}/api/admin/roles`);
      expect(rolesRes.ok()).toBeTruthy();
      const rolesJson = (await rolesRes.json()) as {
        roles: {
          id: string;
          slug: string;
          displayName: string;
          version: number;
          permissions: string[];
        }[];
      };
      const mcRole = rolesJson.roles.find(
        (r) =>
          r.displayName === customRoleName ||
          r.slug === customRoleName.toLowerCase(),
      );
      expect(mcRole).toBeTruthy();
      const revokeRes = await page.request.put(
        `${API_BASE}/api/admin/roles/${mcRole!.id}/permissions`,
        {
          data: {
            permissions: mcRole!.permissions.filter(
              (p) => p !== "raffle.manage",
            ),
            expectedVersion: mcRole!.version,
          },
          headers: { "x-csrf-token": adminCsrfToken, Origin: WEB_ORIGIN },
        },
      );
      expect(revokeRes.ok()).toBeTruthy();

      // Subsequent protected request by MC user must be rejected with 403 immediately
      const revokedRaffle = await mcPage.request.post(
        `${API_BASE}/api/sessions`,
        {
          data: { toolId: "live-raffle", title: "Sorteio Revogado" },
          headers: {
            "x-csrf-token": mcCsrf,
            Origin: WEB_ORIGIN,
          },
        },
      );
      expect(revokedRaffle.status()).toBe(403);

      await mcContext.close();
    } finally {
      await adminContext?.close();
      await adminSession?.api.dispose();
    }
  });
});
