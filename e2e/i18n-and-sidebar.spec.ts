import { test, expect } from "@playwright/test";

test.describe("MeetStack i18n and Collapsible Tools Sidebar", () => {
  test.beforeEach(async ({ page }) => {
    // Clear localStorage to test default pt-BR state
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("should render default Portuguese (pt-BR) with Brazilian flag and correct layout", async ({
    page,
  }) => {
    await page.goto("/");

    // Verify HTML lang attribute
    const htmlLang = await page.locator("html").getAttribute("lang");
    expect(htmlLang).toBe("pt-BR");

    // Verify Flag in language selector
    const langButton = page.getByRole("button", { name: /Idioma/i });
    await expect(langButton).toBeVisible();
    await expect(langButton).toContainText("🇧🇷");
    await expect(langButton).toContainText("PT");

    // Verify Portuguese navigation labels
    await expect(page.getByRole("button", { name: "Catálogo" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Tools/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Documentação" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Configurações" }),
    ).toBeVisible();

    // Verify Tools menu contains Live Presentations & Live Raffle
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).toBeVisible();

    // Verify Portuguese catalog titles & badges
    await expect(
      page.locator(
        "text=Ferramentas para apresentações, sorteios e interações ao vivo",
      ),
    ).toBeVisible();
    await expect(page.locator("text=Beta")).toHaveCount(0);
  });

  test("should switch to English instantly without page reload when selecting US flag", async ({
    page,
  }) => {
    await page.goto("/");

    // Open language dropdown
    const langButton = page.getByRole("button", { name: /Idioma/i });
    await langButton.click();

    // Click English option (🇺🇸 English)
    const enOption = page.getByRole("option", { name: /English/i });
    await expect(enOption).toBeVisible();
    await expect(enOption).toContainText("🇺🇸");
    await enOption.click();

    // Verify HTML lang attribute updated to en
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Verify Language button now shows US flag
    const updatedLangButton = page.getByRole("button", { name: /Language/i });
    await expect(updatedLangButton).toBeVisible();
    await expect(updatedLangButton).toContainText("🇺🇸");
    await expect(updatedLangButton).toContainText("EN");

    // Verify instant translation without page reload
    await expect(page.getByRole("button", { name: "Catalog" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Documentation" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    await expect(
      page.locator(
        "text=Tools for presentations, raffles, and live interactions",
      ),
    ).toBeVisible();
    await expect(page.locator("text=Beta")).toHaveCount(0);

    // Tool names remain in English
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).toBeVisible();

    // Verify localStorage persistence
    const savedLang = await page.evaluate(() =>
      localStorage.getItem("meetstack_language"),
    );
    expect(savedLang).toBe("en");
  });

  test("should persist language preference across page reload", async ({
    page,
  }) => {
    await page.goto("/");

    // Set to English
    const langButton = page.getByRole("button", { name: /Idioma/i });
    await langButton.click();
    await page.getByRole("option", { name: /English/i }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Reload page
    await page.reload();

    // Verify still English
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", { name: "Catalog" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Documentation" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    const updatedLangButton = page.getByRole("button", { name: /Language/i });
    await expect(updatedLangButton).toContainText("🇺🇸");

    // Switch back to Portuguese
    await updatedLangButton.click();
    await page.getByRole("option", { name: /Português/i }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(page.getByRole("button", { name: "Catálogo" })).toBeVisible();
  });

  test("should collapse and expand the Tools menu and persist state", async ({
    page,
  }) => {
    await page.goto("/");

    const toolsButton = page.getByRole("button", { name: /Tools/i });
    await expect(toolsButton).toBeVisible();

    // Tools is expanded by default
    await expect(toolsButton).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).toBeVisible();

    // Collapse Tools
    await toolsButton.click();
    await expect(toolsButton).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).not.toBeVisible();

    // Verify state persisted in localStorage
    const savedExpanded = await page.evaluate(() =>
      localStorage.getItem("meetstack_sidebar_tools_expanded"),
    );
    expect(savedExpanded).toBe("false");

    // Expand Tools again
    await toolsButton.click();
    await expect(toolsButton).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).toBeVisible();
  });

  test("should auto-expand Tools menu when navigating to a tool route", async ({
    page,
  }) => {
    await page.goto("/");

    // Collapse Tools first
    const toolsButton = page.getByRole("button", { name: /Tools/i });
    await toolsButton.click();
    await expect(toolsButton).toHaveAttribute("aria-expanded", "false");

    // Navigate to Documentation
    await page.getByRole("button", { name: "Documentação" }).click();
    await expect(page.locator("text=Guia do Organizador")).toBeVisible();

    // Navigate directly to Live Presentations route by URL
    await page.goto("/tools/live-presentations");

    // The Tools menu must auto-expand because the active route belongs to Tools
    await expect(toolsButton).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Live Raffle" }),
    ).toBeVisible();
  });

  test("should translate Documentation view completely", async ({ page }) => {
    await page.goto("/");

    // Navigate to Documentation
    await page.getByRole("button", { name: "Documentação" }).click();
    await expect(page.locator("text=Guia do Organizador")).toBeVisible();
    await expect(page.locator("text=Arquitetura Técnica")).toBeVisible();
    await expect(page.locator("text=Infraestrutura & DR")).toBeVisible();

    // Switch to English
    const langButton = page.getByRole("button", { name: /Idioma/i });
    await langButton.click();
    await page.getByRole("option", { name: /English/i }).click();

    // Documentation headers and tabs must translate to English
    await expect(page.locator("text=Organizer Guide")).toBeVisible();
    await expect(page.locator("text=Technical Architecture")).toBeVisible();
    await expect(page.locator("text=Infrastructure & DR")).toBeVisible();
  });
});
