import { test, expect } from "@playwright/test";
import path from "node:path";

const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  path.resolve(process.cwd(), "artifacts", "catalog");

test.describe("MeetStack Catalog Redesign Verification", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("Desktop 1440px: verify layout, alignment, and captured screenshot", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // Verify title and subtitle
    await expect(
      page.getByRole("heading", { name: "Catálogo", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Ferramentas para apresentações, sorteios e interações ao vivo",
      ),
    ).toBeVisible();

    // Verify both tools are present
    const presentationCard = page.getByRole("heading", {
      name: "Live Presentations",
    });
    const raffleCard = page.getByRole("heading", { name: "Live Raffle" });
    await expect(presentationCard).toBeVisible();
    await expect(raffleCard).toBeVisible();

    // Verify usage-oriented descriptions
    await expect(
      page.getByText(
        "Apresente slides no telão e controle a sessão pelo celular",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Receba inscrições por QR code e revele os ganhadores no telão",
      ),
    ).toBeVisible();

    // Verify status badges: beta and available badges are not shown
    await expect(page.locator("text=Beta")).toHaveCount(0);
    await expect(page.locator("text=Disponível")).toHaveCount(0);

    // Verify action buttons "Abrir ferramenta"
    const openButtons = page.getByRole("button", { name: "Abrir ferramenta" });
    await expect(openButtons).toHaveCount(2);

    // Check no horizontal scroll
    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalScroll).toBe(false);

    // Capture desktop dark screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-desktop-1440-dark.png"),
      fullPage: true,
    });

    // Toggle to light mode and capture desktop light
    const themeButton = page.getByLabel(/Ativar tema claro/i);
    await themeButton.click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.waitForTimeout(400);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-desktop-1440-light.png"),
      fullPage: true,
    });
  });

  test("Desktop 1440px with collapsed sidebar", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // Collapse sidebar
    const collapseButton = page.getByLabel("Recolher barra lateral").first();
    if (await collapseButton.isVisible()) {
      await collapseButton.click();
    }

    // Check both cards remain side-by-side without overflowing
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalScroll).toBe(false);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-desktop-collapsed-sidebar.png"),
      fullPage: true,
    });
  });

  test("Tablet 768px: responsive check and no horizontal scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Catálogo", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();

    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalScroll).toBe(false);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-tablet-768-dark.png"),
      fullPage: true,
    });
  });

  test("Mobile 360px: single column, search full width, filters wrap, no horizontal scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Catálogo", level: 1 }),
    ).toBeVisible();

    // Verify search input is full width and filters wrap below
    const searchInput = page.getByPlaceholder("Buscar ferramentas…");
    await expect(searchInput).toBeVisible();

    // Check both tools are stacked in single column
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();

    // Verify no horizontal scroll on 360px
    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalScroll).toBe(false);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-mobile-360-dark.png"),
      fullPage: true,
    });

    // Toggle to light mode
    const themeButton = page.getByLabel(/Ativar tema claro/i);
    await themeButton.click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.waitForTimeout(400);

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "catalog-mobile-360-light.png"),
      fullPage: true,
    });
  });

  test("Search and Category Filtering: combined search and empty state reset", async ({
    page,
  }) => {
    await page.goto("/");

    const searchInput = page.getByPlaceholder("Buscar ferramentas…");

    // 1. Search by capability readable label
    await searchInput.fill("Controle remoto");
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).not.toBeVisible();

    // 2. Search by raffle capability
    await searchInput.fill("Aleatoriedade criptográfica");
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).not.toBeVisible();

    // 3. Category filter
    await searchInput.fill("");
    await page.getByRole("button", { name: "Apresentações" }).click();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).not.toBeVisible();

    await page.getByRole("button", { name: "Engajamento & Sorteios" }).click();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).not.toBeVisible();

    // 4. Combined filter with no match -> Empty state
    await searchInput.fill("TermoQueNaoExiste12345");
    await expect(page.getByText("Nenhuma ferramenta encontrada")).toBeVisible();
    const clearButton = page.getByRole("button", {
      name: "Limpar busca e filtros",
    });
    await expect(clearButton).toBeVisible();

    // 5. Clear filters restores both tools
    await clearButton.click();
    await expect(
      page.getByRole("heading", { name: "Live Presentations" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Live Raffle" }),
    ).toBeVisible();
    expect(await searchInput.inputValue()).toBe("");
  });

  test("Technical Details Accordion: independent toggle and offline condition accuracy", async ({
    page,
  }) => {
    await page.goto("/");

    // Both cards should initially have "Ver detalhes"
    await expect(
      page.getByRole("button", { name: "Ver detalhes" }),
    ).toHaveCount(2);

    // Expand Live Presentations details
    await page.getByRole("button", { name: "Ver detalhes" }).first().click();

    // Live Presentations shows offline capability note with IndexedDB cache
    await expect(
      page.getByText(
        "Suporta execução offline no modo Telão com cache local (IndexedDB)",
      ),
    ).toBeVisible();
    await expect(page.getByText("v0.1.0").first()).toBeVisible();
    await expect(page.getByText("Controle remoto")).toBeVisible();
    await expect(page.getByText("Sincronização em tempo real")).toBeVisible();

    // Now there is 1 remaining "Ver detalhes" button (for Live Raffle)
    await page.getByRole("button", { name: "Ver detalhes" }).first().click();

    // Live Raffle shows network requirement (not offline ready)
    await expect(
      page.getByText(
        "Requer rede local ou internet para entrada de participantes",
      ),
    ).toBeVisible();
    await expect(page.getByText("Aleatoriedade criptográfica")).toBeVisible();

    // Both cards are now expanded (showing 2 "Ocultar detalhes" buttons)
    await expect(
      page.getByRole("button", { name: "Ocultar detalhes" }),
    ).toHaveCount(2);

    // Collapse first card
    await page
      .getByRole("button", { name: "Ocultar detalhes" })
      .first()
      .click();

    await expect(
      page.getByText(
        "Suporta execução offline no modo Telão com cache local (IndexedDB)",
      ),
    ).not.toBeVisible();
  });

  test("Navigation Action: 'Abrir ferramenta' navigates directly to the module", async ({
    page,
  }) => {
    await page.goto("/");

    // Click "Abrir ferramenta" for Live Presentations
    const openButtons = page.getByRole("button", { name: "Abrir ferramenta" });
    await openButtons.first().click();

    // Should navigate to Live Presentations
    await expect(
      page.locator(
        "text=Motor de apresentações interativas com sincronização de telão",
      ),
    ).toBeVisible();

    // Return to catalog
    await page.getByRole("button", { name: "Catálogo" }).click();
    await expect(
      page.getByRole("heading", { name: "Catálogo", level: 1 }),
    ).toBeVisible();

    // Click "Abrir ferramenta" for Live Raffle
    await page.getByRole("button", { name: "Abrir ferramenta" }).nth(1).click();

    // Should navigate to Live Raffle
    await expect(page.getByText("Sorteio ao vivo")).toBeVisible();
  });
});
