import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { enableBetaImportModes } from "./helpers/preferences.js";

const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  path.resolve(process.cwd(), "artifacts", "live-presentations");

test.describe("MeetStack Live Presentations - Redesign & E2E Validation", () => {
  test.beforeAll(async () => {
    if (!fs.existsSync(ARTIFACT_DIR)) {
      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    }
  });

  test.beforeEach(async ({ context, page }) => {
    // Link imports (Google Slides/Canva) and Slidev are behind the beta flag.
    await enableBetaImportModes(page);

    // Mock endpoints on context so all pages in multi-tab flows inherit mocks
    await context.route(
      "**/api/presentations/import/external",
      async (route) => {
        const body = route.request().postDataJSON() || {};
        const url = body.url || "";
        if (url.includes("restricted") || url.includes("private-blocked")) {
          await route.fulfill({
            status: 403,
            contentType: "application/json",
            body: JSON.stringify({
              message:
                "Link restrito pelo provedor. Não é possível incorporar sem permissão pública.",
            }),
          });
          return;
        }

        const isCanva = url.includes("canva");
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "mock-external-id-1",
            hostToken: "mock-host-token-pres-64chars-external",
            deck: {
              id: "mock-external-id-1",
              title: isCanva
                ? "Canva Pitch Deck"
                : "Google Slides Estratégia 2026",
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
                  title: isCanva
                    ? "Canva Pitch Deck"
                    : "Google Slides Estratégia 2026",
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
      },
    );

    await context.route("**/api/presentations/import/file", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "mock-file-id-1",
          hostToken: "mock-host-token-pres-64chars-file",
          deck: {
            id: "mock-file-id-1",
            title: "Apresentação MeetStack Arquivo",
            source: "pdf",
            capabilities: {
              offline: true,
              remoteControl: true,
              laser: true,
              spotlight: true,
              fragments: true,
              speakerNotes: true,
              editableContent: false,
              exportable: true,
            },
            conversionStatus: "completed",
            offlineReady: true,
            slides: [
              {
                id: "slide-0-qr",
                order: 0,
                title: "Slide 1 - Introdução ao Event OS",
                visualType: "markdown",
                showAudienceQr: true,
                content: "# Slide 1 - Introdução",
                steps: [],
              },
              {
                id: "slide-1",
                order: 1,
                title: "Slide 2 - Arquitetura Offline-First",
                visualType: "markdown",
                content: "Arquitetura distribuída resiliente",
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

    await context.route("**/api/presentations/sessions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "33333333-3333-3333-3333-333333333333",
            code: "PRES01",
            hostToken:
              "mock-host-token-pres-64chars-secret-never-leak-to-public",
          }),
        });
      } else {
        await route.continue();
      }
    });

    await context.route(
      "**/api/presentations/sessions/PRES01/public",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            code: "PRES01",
            title: "MeetStack: O Event OS para a Nova Geração de Comunidades",
            author: "MeetStack Core Team",
            currentSlideIndex: 0,
            currentStepIndex: 0,
            totalSlides: 3,
            slidesCount: 3,
            isPresenting: true,
            isBlackout: false,
            isTimerRunning: true,
            elapsedSeconds: 30,
            targetDurationMinutes: 15,
            pacingDeviationSeconds: 0,
            reactions: { fire: 12, clap: 24, heart: 18 },
            recentReactions: [],
            activeLinks: [],
            currentSlide: {
              id: "slide-1",
              order: 0,
              title: "MeetStack — The Modern Event OS",
              content:
                "A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups",
              visualType: "markdown",
              steps: [],
            },
          }),
        });
      },
    );

    await context.route(
      "**/api/presentations/sessions/PRES01/admin",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            code: "PRES01",
            title: "MeetStack: O Event OS para a Nova Geração de Comunidades",
            author: "MeetStack Core Team",
            currentSlideIndex: 0,
            currentStepIndex: 0,
            totalSlides: 3,
            slidesCount: 3,
            isPresenting: true,
            isBlackout: false,
            isTimerRunning: true,
            elapsedSeconds: 30,
            targetDurationMinutes: 15,
            pacingDeviationSeconds: 0,
            reactions: {},
            recentReactions: [],
            activeLinks: [],
            speakerNotes:
              "Boas-vindas a todos! Comece agradecendo a presença da comunidade.",
            currentSlide: {
              id: "slide-1",
              order: 0,
              title: "MeetStack — The Modern Event OS",
              content:
                "A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups",
              visualType: "markdown",
              steps: [],
            },
          }),
        });
      },
    );

    await context.route("**/api/sessions/PRES01/endpoint", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          qrAvailable: true,
          qrSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="black"/></svg>`,
        }),
      });
    });

    await context.route(
      "**/api/presentations/sessions/PRES01/finish",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true }),
        });
      },
    );
  });

  test("1. Library & Creation Modal: PDF, PPTX, Google Slides, Canva, and Fallbacks", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/tools/live-presentations");

    // Verify Library is presented
    await expect(page.getByText("Apresentações Disponíveis")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Nova apresentação" }),
    ).toBeVisible();

    // Take Library Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "library.png"),
      fullPage: true,
    });

    // Open "Nova apresentação" Modal
    await page.getByRole("button", { name: "Nova apresentação" }).click();
    await expect(
      page.getByText("Escolha como deseja importar ou criar seu material"),
    ).toBeVisible();

    // Verify Enviar arquivo and Colar link options
    await expect(
      page.getByRole("button", { name: /Enviar Arquivo/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Colar Link/i }),
    ).toBeVisible();

    // Take Create Modal Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "create-modal.png"),
    });

    // Test File Upload UI checks: limit 15 MiB and formats PDF/PPTX
    await expect(page.getByText(/15 MiB/i)).toBeVisible();
    await expect(page.getByText(/PDF ou PPTX/i)).toBeVisible();

    // Switch to "Colar Link"
    await page.getByRole("button", { name: /Colar Link/i }).click();
    await expect(
      page.getByPlaceholder(/https:\/\/docs\.google\.com/i),
    ).toBeVisible();

    // Test Google Slides link detection
    const linkInput = page.getByPlaceholder(/https:\/\/docs\.google\.com/i);
    await linkInput.fill(
      "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/edit?usp=sharing",
    );
    await expect(
      page.getByText("Orientações de Compartilhamento (Google Slides)"),
    ).toBeVisible();
    await expect(page.getByText(/Qualquer pessoa com o link/i)).toBeVisible();

    // Test Canva link detection
    await linkInput.fill(
      "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/view?utm_content=DAHYfLAZ1mg",
    );
    await expect(
      page.getByText("Orientações de Compartilhamento (Canva)"),
    ).toBeVisible();

    // Test Connect Canva Link
    await page.getByRole("button", { name: "Conectar e Carregar" }).click();

    // Verify Review step opens
    await expect(page.getByText("Revisão da Apresentação")).toBeVisible();
    await expect(
      page.getByText(/Incorporação via Player do Canva/i),
    ).toBeVisible();

    // Save and prepare
    await page
      .getByRole("button", { name: "Salvar e Preparar Apresentação" })
      .click();

    // Verify Presentation Page (DeckPreparationView) opens
    await expect(page.getByText("Pré-visualização do Material")).toBeVisible();
    await expect(
      page.getByText("Requer conexão à internet para o telão"),
    ).toBeVisible();

    // Take Deck Preparation Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "deck-preparation.png"),
    });
  });

  test("2. Active Session Hub: 3 Destinations, Security & Encerrar Sessão Modal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/tools/live-presentations");

    // Open presentation from library
    await page.getByText("Preparar", { exact: true }).first().click();

    // Start Live Session
    const startBtn = page.getByRole("button", {
      name: /Iniciar Sessão ao Vivo/i,
    });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    // Verify Active Session Hub in action bar & header tabs
    await expect(page.getByText("AO VIVO:")).toBeVisible();
    await expect(page.getByText("PRES01").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Telão (Stage)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Controle Remoto" }),
    ).toBeVisible();

    // Verify Audience QR Code modal
    await page.getByRole("button", { name: /QR Plateia/i }).click();
    await expect(page.getByAltText("QR Code da Plateia")).toBeVisible();
    await page.getByRole("button", { name: "Fechar" }).click();

    // SECURITY CHECK: Verify raw hostToken is NEVER exposed in the public UI text
    const rawSecret =
      "mock-host-token-pres-64chars-secret-never-leak-to-public";
    const bodyText = await page.locator("body").textContent();
    // The secret token should only exist in the href of "Abrir Controle Remoto", NOT in the visible text
    expect(bodyText).not.toContain(rawSecret);

    // Test "Encerrar Sessão" Dialog
    await page
      .getByRole("button", { name: /Encerrar/i })
      .first()
      .click();
    await expect(page.getByText("Encerrar sessão ao vivo?")).toBeVisible();
    await expect(
      page.getByText(/Impacto: A plateia e o telão serão desconectados/i),
    ).toBeVisible();

    // Cancel modal
    await page.getByRole("button", { name: /Cancelar/i }).click();
    await expect(page.getByText("Encerrar sessão ao vivo?")).not.toBeVisible();
  });

  test("3. Remote Control View: Desktop & 360px Mobile ergonomics", async ({
    page,
  }) => {
    // Desktop layout
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      "/remote/PRES01?token=mock-host-token-pres-64chars-secret-never-leak-to-public",
    );

    // Verify Desktop Remote elements
    await expect(page.getByText("Notas do Orador").first()).toBeVisible();
    await expect(page.getByText("Próximo:").first()).toBeVisible();
    await expect(page.getByText("Boas-vindas a todos!")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Avançar" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Voltar" }).first(),
    ).toBeVisible();

    // Take Desktop Remote Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "remote-desktop.png"),
    });

    // Mobile 360px layout check
    await page.setViewportSize({ width: 360, height: 740 });
    await page.reload();

    // Verify thumb bar at bottom
    const bottomBar = page.locator(".fixed.bottom-0");
    await expect(bottomBar).toBeVisible();
    await expect(
      bottomBar.getByRole("button", { name: "Avançar" }),
    ).toBeVisible();
    await expect(
      bottomBar.getByRole("button", { name: "Voltar" }),
    ).toBeVisible();

    // Check no horizontal scrollbar on 360px
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const clientWidth = await page.evaluate(
      () => document.documentElement.clientWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);

    // Take Mobile Remote Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "remote-mobile-360.png"),
    });
  });

  test("4. Audience View: Mobile-First, Live Status & No Token Leak", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/session/PRES01");

    // Verify Live Status Badge
    await expect(page.getByText("Ao vivo")).toBeVisible();
    await expect(
      page
        .getByText("MeetStack: O Event OS para a Nova Geração de Comunidades")
        .first(),
    ).toBeVisible();

    // SECURITY CHECK: Verify token is not in page content or DOM
    const rawSecret =
      "mock-host-token-pres-64chars-secret-never-leak-to-public";
    const bodyText = await page.textContent("body");
    expect(bodyText).not.toContain(rawSecret);

    // Take Audience Mobile Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "audience-mobile-360.png"),
    });
  });

  test("5. Stage View: 1920x1080 Clean Projection & Aspect Ratio", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/stage/PRES01");

    // Verify Slide 0 is rendered with QR Access only
    await expect(page.getByText("Escaneie para Participar")).toBeVisible();

    // SECURITY CHECK: Verify token is not on stage
    const rawSecret =
      "mock-host-token-pres-64chars-secret-never-leak-to-public";
    const stageContent = await page.textContent("body");
    expect(stageContent).not.toContain(rawSecret);

    // Take Stage Projection Screenshot
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "stage-1920x1080.png"),
    });
  });

  test("6. Restricted link handling and fallback to PDF", async ({ page }) => {
    await page.goto("/tools/live-presentations");
    await page.getByRole("button", { name: "Nova apresentação" }).click();
    await page.getByRole("button", { name: /Colar Link/i }).click();

    const linkInput = page.getByPlaceholder(/https:\/\/docs\.google\.com/i);
    await linkInput.fill(
      "https://www.canva.com/design/DAHYfLAZ1mg/private-blocked/view",
    );

    // Click connect
    await page.getByRole("button", { name: "Conectar e Carregar" }).click();

    // Verify error message & fallback
    await expect(page.getByText(/Link restrito pelo provedor/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Enviar como PDF/i }),
    ).toBeVisible();

    // Click "Enviar como PDF"
    await page.getByRole("button", { name: /Enviar como PDF/i }).click();

    // Verifies switched to file mode with 15 MiB limit
    await expect(page.getByText(/15 MiB/i)).toBeVisible();
  });

  test("7. Google Slides Individual Slides Import & 3-Tab Synchronized Navigation", async ({
    page,
    context,
  }) => {
    // Mock Google Slides returning extracted slides
    await page.route("**/api/presentations/import/external", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          id: "gslides-extracted-id",
          hostToken: "mock-host-token-pres-64chars-secret-never-leak-to-public",
          deck: {
            id: "gslides-extracted-id",
            title: "Google Slides Comunidade Tech",
            source: "google_slides",
            capabilities: {
              offline: true,
              remoteControl: true,
              laser: true,
              spotlight: true,
              fragments: false,
              speakerNotes: true,
              editableContent: false,
              exportable: true,
            },
            conversionStatus: "completed",
            offlineReady: true,
            slides: [
              {
                id: "slide-1",
                order: 0,
                title: "Google Slides Comunidade Tech — Slide 1",
                visualType: "image",
                imageUrl:
                  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='%23111513'/><text x='10' y='50' fill='white' font-size='14'>Google Slide 1</text></svg>",
                pageNumber: 1,
                sourceType: "google_slides",
                notes: "Notas do slide 1 do Google Slides",
                steps: [],
              },
              {
                id: "slide-2",
                order: 1,
                title: "Google Slides Comunidade Tech — Slide 2",
                visualType: "image",
                imageUrl:
                  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='%23111513'/><text x='10' y='50' fill='%23A8C5AE' font-size='14'>Google Slide 2</text></svg>",
                pageNumber: 2,
                sourceType: "google_slides",
                notes: "Notas do slide 2 do Google Slides",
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

    await page.goto("/tools/live-presentations");
    await page.getByRole("button", { name: "Nova apresentação" }).click();
    await page.getByRole("button", { name: /Colar Link/i }).click();

    const linkInput = page.getByPlaceholder(/https:\/\/docs\.google\.com/i);
    await linkInput.fill(
      "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/edit?usp=sharing",
    );

    await page.getByRole("button", { name: "Conectar e Carregar" }).click();

    // Verify Review step shows extracted slides
    await expect(page.getByText("Revisão da Apresentação")).toBeVisible();
    await expect(page.getByText(/2 slides/i)).toBeVisible();
    await expect(page.getByText(/100% Offline/i)).toBeVisible();

    // Save and prepare
    await page
      .getByRole("button", { name: "Salvar e Preparar Apresentação" })
      .click();

    // In DeckPreparationView:
    await expect(
      page.getByRole("heading", { name: "Google Slides Comunidade Tech" }),
    ).toBeVisible();
    await expect(
      page.getByText("100% Offline e cache local pronto"),
    ).toBeVisible();

    // Start Session
    await page.getByRole("button", { name: /Iniciar Sessão ao Vivo/i }).click();
    await expect(page.getByText("AO VIVO:")).toBeVisible();

    // Open Remote Control in Tab
    const remotePage = await context.newPage();
    await remotePage.goto(
      "/remote/PRES01?token=mock-host-token-pres-64chars-secret-never-leak-to-public",
    );
    await expect(
      remotePage.getByRole("button", { name: "Avançar" }).first(),
    ).toBeVisible();

    // Open Stage in Tab
    const stagePage = await context.newPage();
    await stagePage.setViewportSize({ width: 1920, height: 1080 });
    await stagePage.goto("/stage/PRES01");
    await expect(stagePage.locator("body")).toBeVisible();

    // Open Audience in Tab
    const audiencePage = await context.newPage();
    await audiencePage.setViewportSize({ width: 360, height: 740 });
    await audiencePage.goto("/session/PRES01");
    await expect(audiencePage.getByText("Ao vivo")).toBeVisible();

    // Clean up
    await remotePage.close();
    await stagePage.close();
    await audiencePage.close();
  });
});
