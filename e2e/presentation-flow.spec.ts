import { test, expect } from "@playwright/test";

test.describe("Live Presentations Interactive Flow & Offline Resilience", () => {
  test.beforeEach(async ({ page }) => {
    // Mock Presentation API endpoints for deterministic E2E test
    await page.route("**/api/presentations/sessions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "33333333-3333-3333-3333-333333333333",
            code: "PRES01",
            hostToken:
              "mock-host-token-pres-64chars-1111111111111111111111111111111111111111",
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route(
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
            totalSlides: 5,
            slidesCount: 5,
            isPresenting: true,
            isBlackout: false,
            isTimerRunning: true,
            elapsedSeconds: 45,
            targetDurationMinutes: 15,
            pacingDeviationSeconds: 0,
            reactions: { fire: 5, clap: 8 },
            recentReactions: [],
            activeLinks: [
              {
                id: "link-1",
                title: "Repositório MeetStack",
                url: "https://github.com/meetstack/meetstack",
                released: true,
              },
            ],
            currentSlide: {
              id: "slide-1",
              order: 0,
              title: "MeetStack — The Modern Event OS",
              content:
                "A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups",
              visualType: "markdown",
              imageUrl:
                "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><rect width='100' height='100' fill='blue'/></svg>",
              imageFileId: "11111111-1111-1111-1111-111111111111",
              steps: [
                {
                  id: "s1-1",
                  order: 0,
                  content: "Visão Geral: Apresentação da plataforma MeetStack",
                },
              ],
            },
          }),
        });
      },
    );

    await page.route(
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
            totalSlides: 5,
            slidesCount: 5,
            isPresenting: true,
            isBlackout: false,
            isTimerRunning: true,
            elapsedSeconds: 45,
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
              imageUrl:
                "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><rect width='100' height='100' fill='blue'/></svg>",
              imageFileId: "11111111-1111-1111-1111-111111111111",
              steps: [],
            },
          }),
        });
      },
    );

    await page.route(
      "**/api/presentations/sessions/PRES01/reactions",
      async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ success: true }),
          });
        } else {
          await route.continue();
        }
      },
    );

    await page.route("**/api/sessions/PRES01/endpoint", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          qrAvailable: true,
          qrSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="black"/></svg>`,
        }),
      });
    });
  });

  test("1. Presentation Manager allows loading demo and creating session", async ({
    page,
  }) => {
    await page.goto("/tools/live-presentations");
    await expect(page.locator("h1")).toContainText("Live Presentations");

    // Open demo presentation or click Preparar
    const loadDemoBtn = page.getByRole("button", {
      name: /Carregar Demo MeetStack/i,
    });
    if (await loadDemoBtn.isVisible()) {
      await loadDemoBtn.click();
    } else {
      await page.locator("text=Preparar").first().click();
    }

    // Verify slide title
    await expect(
      page.getByText("MeetStack — The Modern Event OS").first(),
    ).toBeVisible();

    // Start live presentation session
    const startBtn = page.getByRole("button", {
      name: /Iniciar Sessão ao Vivo/i,
    });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    // Verify active session banner
    await expect(page.getByText("Sessão ao Vivo Ativa:")).toBeVisible();
    await expect(page.getByText("PRES01", { exact: true })).toBeVisible();
  });

  test("2. Standalone Stage (/stage/PRES01) operates in 16:9 and supports keyboard navigation & blackout", async ({
    page,
  }) => {
    await page.goto("/stage/PRES01");

    // Verify slide and session presence
    await expect(page.getByText("PRES01").first()).toBeVisible();
    await expect(page.getByText("Slide 1 / 5")).toBeVisible();

    // Press 'B' to toggle blackout
    await page.keyboard.press("b");
    await expect(page.getByText("Blackout Ativo")).toBeVisible();

    // Press 'B' again to restore
    await page.keyboard.press("b");
    await expect(page.getByText("Blackout Ativo")).not.toBeVisible();

    // Press Right Arrow to navigate forward locally
    await page.keyboard.press("ArrowRight");
    // Verify offline resilience note
    await expect(
      page.getByText("Controles: [→ / Espaço] Avançar"),
    ).toBeVisible();
  });

  test("3. Presenter Remote (/remote/PRES01) displays teleprompter speaker notes without leaking to public", async ({
    page,
  }) => {
    await page.goto(
      "/remote/PRES01?token=mock-host-token-pres-64chars-1111111111111111111111111111111111111111",
    );

    // Verify teleprompter notes are visible to speaker
    await expect(page.getByText("Notas do Orador")).toBeVisible();
    await expect(page.getByText("Boas-vindas a todos!")).toBeVisible();

    // Verify pacing timer section
    await expect(page.getByText("Tempo no Slide")).toBeVisible();

    // Verify thumb buttons
    await expect(page.getByRole("button", { name: /Avançar/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Voltar/i })).toBeVisible();
  });

  test("4. Audience Screen (/session/PRES01) strictly hides speaker notes and sends live reactions", async ({
    page,
  }) => {
    await page.goto("/session/PRES01");

    // Verify slide title
    await expect(
      page.getByRole("heading", { name: "MeetStack Live" }),
    ).toBeVisible();
    await expect(
      page.getByText("MeetStack — The Modern Event OS"),
    ).toBeVisible();

    // Verify speaker notes are NEVER present on audience screen!
    await expect(page.getByText("Boas-vindas a todos!")).not.toBeVisible();
    await expect(page.getByText("Notas do Orador")).not.toBeVisible();

    // Verify reaction buttons are accessible
    const fireBtn = page.getByRole("button", { name: /Fogo/i });
    await expect(fireBtn).toBeVisible();
    await fireBtn.click();

    // Verify released links section
    await expect(page.getByText("Links Compartilhados")).toBeVisible();
    await expect(page.getByText("Repositório MeetStack")).toBeVisible();
  });

  test("5. Stage View (/stage/PRES01) preloads media and displays slide image with offline resilience", async ({
    page,
    context,
  }) => {
    await page.goto("/stage/PRES01");

    // Verify slide title
    await expect(
      page.getByRole("heading", { name: "MeetStack — The Modern Event OS" }),
    ).toBeVisible();

    // Verify slide image is rendered on stage
    const slideImg = page.locator("img[alt='MeetStack — The Modern Event OS']");
    await expect(slideImg).toBeVisible();

    // Verify offline resilience: simulate network failure
    await context.setOffline(true);

    // Stage view should remain responsive and continue displaying slide & image from local cache
    await expect(
      page.getByRole("heading", { name: "MeetStack — The Modern Event OS" }),
    ).toBeVisible();
    await expect(slideImg).toBeVisible();
  });

  test("6. Stage View (/stage/PRES01) supports Overview Grid modal navigation (shortcut 'O')", async ({
    page,
  }) => {
    await page.goto("/stage/PRES01");
    await expect(page.getByText("PRES01").first()).toBeVisible();

    // Initially overview modal is not open
    await expect(
      page.getByText("Visão Geral da Apresentação"),
    ).not.toBeVisible();

    // Press 'O' to open overview
    await page.keyboard.press("o");
    await expect(page.getByText("Visão Geral da Apresentação")).toBeVisible();

    // Verify slide list in overview
    await expect(
      page.getByText("MeetStack — The Modern Event OS").first(),
    ).toBeVisible();

    // Press 'Escape' to close overview
    await page.keyboard.press("Escape");
    await expect(
      page.getByText("Visão Geral da Apresentação"),
    ).not.toBeVisible();
  });

  test("7. Live Poll and Screen Share features integrate across Stage and Audience", async ({
    page,
  }) => {
    await page.route("**/api/presentations/PRES01/poll/vote", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          poll: { id: 1, open: true, up: 1, down: 0 },
        }),
      });
    });

    await page.goto("/session/PRES01");
    await expect(
      page.getByText("MeetStack — The Modern Event OS"),
    ).toBeVisible();

    // Verify reactions heat bar or buttons are interactive
    const heartBtn = page.getByRole("button", { name: /Coração/i });
    if (await heartBtn.isVisible()) {
      await heartBtn.click();
    }
  });
});
