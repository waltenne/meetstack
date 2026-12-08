import { test, expect } from "@playwright/test";

test.describe("MeetStack E2E Navigation & Catalog", () => {
  test("should render the home page catalog with both registered tools", async ({
    page,
  }) => {
    await page.goto("/");

    // Verify Brand title & Event OS heading
    await expect(
      page.getByRole("button", { name: "MeetStack Event OS · MVP" }),
    ).toBeVisible();
    await expect(
      page.locator(
        "text=Ferramentas para apresentações, sorteios e interações ao vivo",
      ),
    ).toBeVisible();

    // Verify both modules in the catalog
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();

    // Verify beta badge is not shown
    await expect(page.locator("text=Beta")).toHaveCount(0);
  });

  test("should filter tools by search query in real time", async ({ page }) => {
    await page.goto("/");

    const searchInput = page.getByPlaceholder("Buscar ferramentas…");
    await searchInput.fill("Sorteios");

    // Live Raffle matches "Sorteios", Live Presentations does not
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).not.toBeVisible();

    // Clear search
    await searchInput.fill("");
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();
  });

  test("should navigate to Live Presentations and switch tabs", async ({
    page,
  }) => {
    await page.goto("/");

    // Open Tools if needed and click Live Presentations
    const toolsButton = page.getByRole("button", { name: /Tools/i });
    if (await toolsButton.isVisible()) {
      const isExpanded = await toolsButton.getAttribute("aria-expanded");
      if (isExpanded === "false") {
        await toolsButton.click();
      }
    }
    await page.getByRole("button", { name: "Live Presentations" }).click();

    // Verify Live Presentations Shell is rendered
    await expect(
      page.locator(
        "text=Motor de apresentações interativas com sincronização de telão",
      ),
    ).toBeVisible();
    await expect(page.getByText("Apresentações Disponíveis")).toBeVisible();

    // Header tabs appear when opening a presentation
    await expect(
      page.getByRole("button", { name: "Telão (Stage)" }),
    ).not.toBeVisible();
    await page.locator("text=Preparar").first().click();

    // Switch to Telão (Stage) tab
    await page.getByRole("button", { name: "Telão (Stage)" }).click();
    await expect(
      page.locator("text=Visualização integrada do telão"),
    ).toBeVisible();
    await expect(
      page.locator("text=Abrir em Nova Janela Fullscreen"),
    ).toBeVisible();

    // Switch to Controle Remoto tab
    await page.getByRole("button", { name: "Controle Remoto" }).click();
    await expect(
      page.locator("text=Controle remoto mobile para a sessão"),
    ).toBeVisible();
  });

  test("should navigate to Sorteio and verify telão view", async ({ page }) => {
    await page.goto("/");

    // Navigate via Sidebar (open Tools if collapsed)
    const toolsButton = page.getByRole("button", { name: /Tools/i });
    if (await toolsButton.isVisible()) {
      const isExpanded = await toolsButton.getAttribute("aria-expanded");
      if (isExpanded === "false") {
        await toolsButton.click();
      }
    }
    await page.getByRole("button", { name: "Live Raffle" }).click();

    // Verify Raffle screen is rendered
    await expect(page.getByText("Sorteio ao vivo")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Gerar código|Criar Sorteio|Sortear/i }),
    ).toBeVisible();
  });

  test("should toggle between dark and light themes with accessible action labels", async ({
    page,
  }) => {
    await page.goto("/");

    // Starts in dark mode
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Click toggle button (action describes switching to light theme)
    const themeButton = page.getByLabel(
      /Ativar tema claro|Mudar para tema claro/i,
    );
    await themeButton.click();

    // Expect light mode
    await expect(page.locator("html")).toHaveClass(/light/);

    // Toggle back to dark (action describes switching to dark theme)
    const lightThemeButton = page.getByLabel(
      /Ativar tema escuro|Mudar para tema escuro/i,
    );
    await lightThemeButton.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("should navigate to Settings and display Infrastructure status and operation mode", async ({
    page,
  }) => {
    await page.goto("/");

    // Navigate to Settings
    const settingsButton = page.getByRole("button", { name: "Configurações" });
    await expect(settingsButton).toBeVisible();
    await settingsButton.click();

    // Verify Settings heading & Infrastructure section
    await expect(
      page.getByRole("heading", { name: "Configurações" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Infraestrutura" }),
    ).toBeVisible();

    // Verify Local-First operation mode is displayed
    await expect(page.getByText("Local-First").first()).toBeVisible();

    // Verify system services
    await expect(page.getByText("Backend Fastify")).toBeVisible();
    await expect(page.getByText("PostgreSQL 16")).toBeVisible();
    await expect(page.getByText("Redis 7")).toBeVisible();
    await expect(page.getByText("RustFS Storage")).toBeVisible();
  });
});
