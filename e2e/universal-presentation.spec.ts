import { test, expect } from "@playwright/test";
import { enableBetaImportModes } from "./helpers/preferences.js";

test.describe("Universal Presentation Engine - Native, PDF/PPTX and External", () => {
  test.beforeEach(async ({ page }) => {
    // Link imports (Google Slides/Canva) are behind the beta preference flag.
    await enableBetaImportModes(page);

    // Mock external import endpoint
    await page.route("**/api/presentations/import/external", async (route) => {
      const body = route.request().postDataJSON();
      const isCanva = body.url.includes("canva");
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-2222-3333-4444-555555555555",
          hostToken: "mock-token-external-test",
          deck: {
            id: "11111111-2222-3333-4444-555555555555",
            title: isCanva ? "Canva Deck Test" : "Google Slides Test",
            source: isCanva ? "canva" : "google_slides",
            capabilities: {
              offline: false,
              remoteControl: false,
              laser: true,
              spotlight: true,
              fragments: false,
              speakerNotes: false,
              editableContent: false,
              exportable: false,
            },
            conversionStatus: "completed",
            offlineReady: false,
            slides: [
              {
                id: "slide-0-qr",
                order: 0,
                title: "Participe da Sessão ao Vivo",
                visualType: "markdown",
                showAudienceQr: true,
                content: "# Participe ao Vivo",
                steps: [],
              },
              {
                id: "slide-embed-1",
                order: 1,
                title: isCanva ? "Canva Deck Test" : "Google Slides Test",
                visualType: "embed",
                externalEmbedUrl: isCanva
                  ? "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/view?embed"
                  : "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/embed",
                sourceType: isCanva ? "canva" : "google_slides",
                steps: [],
              },
            ],
            links: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      });
    });
  });

  test("displays entry modes in create presentation modal", async ({
    page,
  }) => {
    await page.goto("/tools/live-presentations");

    // Open creation modal
    await page
      .getByRole("button", { name: "Nova apresentação" })
      .first()
      .click();

    // Check presence of creation tabs in modal
    await expect(
      page.getByRole("button", { name: /Enviar arquivo/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Colar link/i }),
    ).toBeVisible();
  });

  test("renders File Import mode with PDF/PPTX specifications and safety details", async ({
    page,
  }) => {
    await page.goto("/tools/live-presentations");

    // Open creation modal
    await page
      .getByRole("button", { name: "Nova apresentação" })
      .first()
      .click();

    // Verify drop zone & requirements
    await expect(
      page.getByText(/Importação de Apresentação \(PDF e PowerPoint PPTX\)/i),
    ).toBeVisible();
    await expect(page.getByText(/15 MiB/i)).toBeVisible();
    await expect(page.getByText(/Resiliência 100% Offline/i)).toBeVisible();
    await expect(page.getByText(/Bubblewrap/i)).toBeVisible();
  });

  test("connects external Canva and Google Slides presentation with honest capability disclosure", async ({
    page,
  }) => {
    await page.goto("/tools/live-presentations");

    // Open creation modal
    await page
      .getByRole("button", { name: "Nova apresentação" })
      .first()
      .click();

    // Switch to External Presentation tab
    await page.getByRole("button", { name: /Colar link/i }).click();

    await expect(
      page.getByText(/Conectar Apresentação Externa/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Matriz de Capacidades e Limitações/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Navegação remota de slides indisponível/i),
    ).toBeVisible();

    // Click test Canva button
    await page.getByRole("button", { name: /Testar Canva Link/i }).click();

    // Verify input populated with Canva link
    const urlInput = page.locator('input[type="url"]');
    await expect(urlInput).toHaveValue("https://canva.link/lvqol96sgc5ukmn");

    // Connect presentation
    await page.getByRole("button", { name: /Conectar e Carregar/i }).click();

    // Should switch back to editor with loaded Canva presentation
    await expect(page.getByText(/Canva/i).first()).toBeVisible();
    await expect(page.getByText(/Canva Deck Test/i).first()).toBeVisible();
  });
});
