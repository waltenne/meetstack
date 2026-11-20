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
        "text=A caixa de ferramentas para seus eventos de tecnologia",
      ),
    ).toBeVisible();

    // Verify both modules in the catalog
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();

    // Verify status badges
    await expect(page.locator("text=Disponível").first()).toBeVisible();
    await expect(page.locator("text=Beta").first()).toBeVisible();
  });

  test("should filter tools by search query in real time", async ({ page }) => {
    await page.goto("/");

    const searchInput = page.getByPlaceholder(
      "Buscar por nome, descrição ou capacidade...",
    );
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
    await expect(
      page.locator("text=Resiliência Offline no Palco"),
    ).toBeVisible();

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

  test("should navigate to Sorteio and verify telão view", async ({
    page,
  }) => {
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

    // Verify Telão is rendered directly
    await expect(page.locator("text=Participe pelo Celular")).toBeVisible();
    await expect(page.getByText("inscritos", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sortear" })).toBeVisible();
  });

  test("should toggle between dark and light themes", async ({ page }) => {
    await page.goto("/");

    // Starts in dark mode
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Click toggle button
    const themeButton = page.getByLabel("Alternar tema claro e escuro");
    await themeButton.click();

    // Expect light mode
    await expect(page.locator("html")).toHaveClass(/light/);

    // Toggle back to dark
    await themeButton.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});
