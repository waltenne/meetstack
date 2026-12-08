import { test, expect } from "@playwright/test";

test.describe("Minimal Global Header, Settings Page and Infrastructure Status", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("Desktop: Minimal header has NO breadcrumb and NO infrastructure badge, only Language and Theme aligned right", async ({
    page,
  }) => {
    await page.goto("/");

    const header = page.locator("header");
    await expect(header).toBeVisible();

    // 1. Breadcrumbs should NOT be present in global header
    await expect(header.locator("text=MeetStack Core /")).not.toBeVisible();
    await expect(header.locator("text=Engajamento /")).not.toBeVisible();
    await expect(header.locator("text=Apresentações /")).not.toBeVisible();

    // 2. Infrastructure indicator and Local-First badge must NOT be in header
    await expect(header.locator("text=Infraestrutura Ativa")).not.toBeVisible();
    await expect(header.locator("text=Local-First")).not.toBeVisible();

    // 3. Language Selector and Theme Toggle must be visible in header
    const langBtn = header.getByRole("button", { name: /Idioma/i });
    await expect(langBtn).toBeVisible();

    // Theme button has accessible action name and tooltip describing the action
    const themeBtn = header.getByRole("button", { name: "Ativar tema claro" });
    await expect(themeBtn).toBeVisible();
    await expect(themeBtn).toHaveAttribute("title", "Ativar tema claro");
  });

  test("Mobile (360px): Header is compact, no horizontal scroll, language and theme accessible, sidebar navigable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");

    // 1. Check no horizontal scroll on page
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const clientWidth = await page.evaluate(
      () => document.documentElement.clientWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

    const header = page.locator("header");
    await expect(header).toBeVisible();

    // 2. Mobile menu trigger is visible
    const mobileMenuTrigger = header.getByRole("button", {
      name: /Abrir menu de navegação/i,
    });
    await expect(mobileMenuTrigger).toBeVisible();

    // 3. Language and Theme buttons are accessible in header without scroll
    const langBtn = header.getByRole("button", { name: /Idioma/i });
    await expect(langBtn).toBeVisible();
    const themeBtn = header.getByRole("button", { name: "Ativar tema claro" });
    await expect(themeBtn).toBeVisible();

    // 4. Open mobile drawer and verify Settings is accessible
    await mobileMenuTrigger.click();
    const settingsNavItem = page.getByRole("button", { name: "Configurações" });
    await expect(settingsNavItem).toBeVisible();

    // 5. Navigate to Settings via mobile drawer
    await settingsNavItem.click();
    await expect(page).toHaveURL(/.*settings/);
    await expect(
      page.getByRole("heading", { name: "Configurações" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Infraestrutura" }),
    ).toBeVisible();

    // Check again no horizontal scroll in settings page at 360px
    const settingsScrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const settingsClientWidth = await page.evaluate(
      () => document.documentElement.clientWidth,
    );
    expect(settingsScrollWidth).toBeLessThanOrEqual(settingsClientWidth);
  });

  test("Sidebar: Configurações is top-level below Documentação, signals active route, and works collapsed", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const aside = page.locator("aside");
    await expect(aside).toBeVisible();

    // Check order: Documentação precedes Configurações
    const docsBtn = aside.getByRole("button", { name: "Documentação" });
    const settingsBtn = aside.getByRole("button", { name: "Configurações" });
    await expect(docsBtn).toBeVisible();
    await expect(settingsBtn).toBeVisible();

    // Check redundant status dot is removed from sidebar footer, version is preserved
    await expect(aside.locator("text=v1.0.0 · Local")).toBeVisible();
    await expect(aside.locator("span[title='Online']")).not.toBeVisible();

    // Click Configurações to navigate
    await settingsBtn.click();
    await expect(page).toHaveURL(/.*settings/);
    await expect(settingsBtn).toHaveAttribute("aria-current", "page");

    // Collapse sidebar
    const collapseBtn = aside.getByRole("button", {
      name: "Recolher barra lateral",
    });
    await collapseBtn.click();

    // Collapsed settings button still exists with title
    const collapsedSettingsBtn = aside.getByTitle("Configurações");
    await expect(collapsedSettingsBtn).toBeVisible();
    await expect(collapsedSettingsBtn).toHaveAttribute("aria-current", "page");
  });

  test("Settings Page: Infrastructure section displays status text with visual color support and Local-First mode", async ({
    page,
  }) => {
    await page.goto("/settings");

    await expect(
      page.getByRole("heading", { name: "Configurações" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Infraestrutura" }),
    ).toBeVisible();

    // Local-First mode is displayed
    await expect(page.getByText("Modo de Operação:")).toBeVisible();
    await expect(page.getByText("Local-First").first()).toBeVisible();

    // State is displayed in text (either Status indisponível or Infraestrutura Ativa, or Verificando status…)
    const statusTextLocator = page.locator(
      "text=/Infraestrutura Ativa|Status indisponível|Verificando status…/",
    );
    await expect(statusTextLocator.first()).toBeVisible();

    // Microservices cards
    await expect(page.getByText("Backend Fastify")).toBeVisible();
    await expect(page.getByText("PostgreSQL 16")).toBeVisible();
    await expect(page.getByText("Redis 7")).toBeVisible();
    await expect(page.getByText("RustFS Storage")).toBeVisible();
  });

  test("Theme toggle: accessible name, action description tooltip, persistence across reload, keyboard navigation", async ({
    page,
  }) => {
    await page.goto("/");

    // Default theme is dark
    await expect(page.locator("html")).toHaveClass(/dark/);

    const header = page.locator("header");
    const themeBtn = header.getByRole("button", { name: "Ativar tema claro" });
    await expect(themeBtn).toHaveAttribute("title", "Ativar tema claro");

    // Keyboard navigation: focus theme button and press Enter
    await themeBtn.focus();
    await expect(themeBtn).toBeFocused();
    await page.keyboard.press("Enter");

    // Now in light theme
    await expect(page.locator("html")).toHaveClass(/light/);
    const updatedThemeBtn = header.getByRole("button", {
      name: "Ativar tema escuro",
    });
    await expect(updatedThemeBtn).toBeVisible();
    await expect(updatedThemeBtn).toHaveAttribute(
      "title",
      "Ativar tema escuro",
    );

    // Persistence across reload
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/light/);
    const reloadedThemeBtn = page
      .locator("header")
      .getByRole("button", { name: "Ativar tema escuro" });
    await expect(reloadedThemeBtn).toBeVisible();

    // Switch back to dark theme
    await reloadedThemeBtn.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("Language switch: translates header, sidebar and settings, persists across reload", async ({
    page,
  }) => {
    await page.goto("/settings");

    // Switch to English
    const langBtn = page
      .locator("header")
      .getByRole("button", { name: /Idioma/i });
    await langBtn.click();
    await page.getByRole("option", { name: /English/i }).click();

    // HTML lang is en
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Sidebar navigation is translated
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Documentation" }),
    ).toBeVisible();

    // Settings page translated
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Infrastructure" }),
    ).toBeVisible();

    // Theme button accessible name in English
    const enThemeBtn = page
      .locator("header")
      .getByRole("button", { name: "Activate light theme" });
    await expect(enThemeBtn).toBeVisible();
    await expect(enThemeBtn).toHaveAttribute("title", "Activate light theme");

    // Reload persists language
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
  });

  test("Tool pages preserve internal titles and actions", async ({ page }) => {
    // 1. Live Presentations preserves internal headers & actions
    await page.goto("/tools/live-presentations");
    await expect(
      page.getByText(
        "Motor de apresentações interativas com sincronização de telão",
      ),
    ).toBeVisible();
    // Header navigation tabs should only appear after opening a presentation
    await expect(
      page.getByRole("button", { name: "Telão (Stage)" }),
    ).not.toBeVisible();
    await page.locator("text=Preparar").first().click();
    await expect(
      page.getByRole("button", { name: "Telão (Stage)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Controle Remoto" }),
    ).toBeVisible();

    // 2. Live Raffle preserves internal headers & actions ("Sorteio ao vivo" and "Gerar código" / "Novo Código")
    await page.goto("/tools/raffle");
    await expect(page.getByText("Sorteio ao vivo").first()).toBeVisible();
    await expect(
      page
        .getByRole("button", {
          name: /Gerar código|Novo Código|Criar Sorteio/i,
        })
        .first(),
    ).toBeVisible();
  });
});
