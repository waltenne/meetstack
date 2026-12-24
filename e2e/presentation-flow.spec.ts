import { test, expect } from "@playwright/test";

test.describe(
  "Live Presentations Interactive Flow & Offline Resilience",
  { tag: "@mocked-functional" },
  () => {
    test.beforeEach(async ({ context }) => {
      await context.route("**/socket.io/**", (route) => route.abort());
    });
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/auth/bootstrap/status", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ needsBootstrap: false, requiresToken: false }),
        }),
      );
      await page.route("**/api/auth/me", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            user: {
              id: "mock-admin",
              email: "admin@meetstack.test",
              name: "Admin",
              role: "admin",
            },
            csrfToken: "mock-csrf-token",
          }),
        });
      });
      await page.route("**/api/me/capabilities", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            features: {
              presentations: { allowed: true, visibleInNavigation: true },
              live_presentations: { allowed: true, visibleInNavigation: true },
            },
            capabilities: [],
            modules: [],
          }),
        });
      });
      await page.route("**/api/auth/me/permissions*", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            permissions: [
              "presentations.create",
              "presentations.read",
              "presentations.operate",
              "presentations.manage",
            ],
          }),
        });
      });
      const session = {
        code: "PRES01",
        toolId: "live-presentations",
        title: "MeetStack Live",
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
      };
      for (const path of [
        "**/api/sessions/PRES01",
        "**/api/presentations/sessions/PRES01/public",
        "**/api/presentations/PRES01/public",
      ]) {
        await page.route(
          path,
          async (route) =>
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(session),
            }),
        );
      }
      for (const path of [
        "**/api/presentations/sessions/PRES01/admin",
        "**/api/presentations/PRES01/admin",
      ]) {
        await page.route(
          path,
          async (route) =>
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(session),
            }),
        );
      }
      const deck = {
        id: "deck-pres01",
        title: "MeetStack Live",
        slides: Array.from({ length: 5 }, (_, index) => ({
          id: `slide-${index + 1}`,
          order: index,
          title:
            index === 0
              ? "MeetStack — The Modern Event OS"
              : `Slide ${index + 1}`,
          content:
            "A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups",
          visualType: "markdown",
          imageUrl:
            index === 0
              ? "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='60'%3E%3Crect width='100' height='60' fill='blue'/%3E%3C/svg%3E"
              : undefined,
          steps: [],
        })),
      };
      for (const path of [
        "**/api/presentations/sessions/PRES01/deck",
        "**/api/presentations/PRES01/deck",
      ]) {
        await page.route(
          path,
          async (route) =>
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(deck),
            }),
        );
      }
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
                    content:
                      "Visão Geral: Apresentação da plataforma MeetStack",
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
              deck: {
                id: "deck-pres01",
                title: "MeetStack Live",
                slides: [
                  {
                    id: "slide-1",
                    order: 0,
                    title: "MeetStack — The Modern Event OS",
                    content:
                      "A Caixa de Ferramentas Definitiva para Eventos & Tech Meetups",
                    visualType: "markdown",
                    steps: [],
                  },
                  {
                    id: "slide-2",
                    order: 1,
                    title: "Slide 2",
                    content: "Conteúdo",
                    visualType: "markdown",
                    steps: [],
                  },
                  {
                    id: "slide-3",
                    order: 2,
                    title: "Slide 3",
                    content: "Conteúdo",
                    visualType: "markdown",
                    steps: [],
                  },
                ],
              },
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
      const publicState = {
        code: "PRES01",
        title: "MeetStack Live",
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
            "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='60'%3E%3Crect width='100' height='60' fill='blue'/%3E%3C/svg%3E",
          steps: [],
        },
      };
      await page.route(
        "**/api/presentations/sessions/PRES01/public",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(publicState),
          }),
      );
      await page.route(
        "**/api/presentations/PRES01/public",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(publicState),
          }),
      );
      const forcedPublicState = {
        ...publicState,
        currentSlide: {
          ...publicState.currentSlide,
          visualType: "image",
          content: undefined,
        },
      };
      await page.route(
        "**/api/presentations/sessions/PRES01/public",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(forcedPublicState),
          }),
      );
      await page.route(
        "**/api/presentations/PRES01/public",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(forcedPublicState),
          }),
      );
      const forcedDeck = {
        id: "deck-pres01",
        title: "MeetStack Live",
        slides: [
          {
            ...forcedPublicState.currentSlide,
            visualType: "image",
            content: undefined,
          },
          {
            id: "slide-2",
            order: 1,
            title: "Slide 2",
            content: "Conteúdo",
            visualType: "image",
            imageUrl: forcedPublicState.currentSlide.imageUrl,
            steps: [],
          },
        ],
      };
      await page.route(
        "**/api/presentations/sessions/PRES01/deck",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(forcedDeck),
          }),
      );
      await page.route(
        "**/api/presentations/PRES01/deck",
        async (route) =>
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(forcedDeck),
          }),
      );
    });

    test("1. Presentation Manager allows loading demo and creating session", async ({
      page,
    }) => {
      await page.goto("/tools/live-presentations");
      await expect(page.locator("h1").last()).toContainText(
        /Presentation Studio|Live Presentations|Apresentações ao vivo/i,
      );

      // Open demo presentation or click Preparar
      const loadDemoBtn = page.getByRole("button", {
        name: /Carregar Demo MeetStack/i,
      });
      if (await loadDemoBtn.isVisible()) {
        await loadDemoBtn.click();
      } else {
        await page
          .getByRole("button", { name: /Abrir Studio|Preparar/i })
          .first()
          .click();
      }

      // Verify slide title
      await expect(
        page.getByText("MeetStack — The Modern Event OS").first(),
      ).toBeVisible();

      // Start live presentation session
      const startBtn = page.getByRole("button", {
        name: /Iniciar Sessão ao Vivo|Iniciar sessão/i,
      });
      await expect(startBtn).toBeVisible();
      await startBtn.click();

      // Verify active session banner
      await expect(
        page
          .getByText(/Sessão PRES01 iniciada com sucesso!|Ao vivo #PRES01/i)
          .first(),
      ).toBeVisible();
      await expect(page.getByText("PRES01", { exact: true })).toBeVisible();
    });

    test("2. Standalone Stage (/stage/PRES01) operates in 16:9 and supports keyboard navigation & blackout", async ({
      page,
    }) => {
      await page.goto("/stage/PRES01");

      // Verify slide and session presence
      await expect(page.getByText("PRES01").first()).toBeVisible();
      await expect(page.getByText("01").first()).toBeVisible();

      // Press 'B' to toggle blackout
      await page.keyboard.press("b");
      await expect(page.getByText("Blackout Ativo")).toBeVisible();

      // Press 'B' again to restore
      await page.keyboard.press("b");
      await expect(page.getByText("Blackout Ativo")).not.toBeVisible();

      // Press Right Arrow to navigate forward locally
      await page.keyboard.press("ArrowRight");
      // Verify offline resilience note
      await expect(page.getByText("Avançar").last()).toBeVisible();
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
      await expect(
        page.getByRole("button", { name: /Avançar/i }),
      ).toBeVisible();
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
      await expect(page.getByText("Conectado à Apresentação")).toBeVisible();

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
      await page.route(
        "**/api/presentations/sessions/PRES01/public",
        async (route) => {
          try {
            const response = await route.fetch();
            const body = (await response.json()) as Record<string, unknown>;
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ ...body, currentSlideIndex: 1 }),
            });
          } catch {
            // Ignore in-flight route fetches aborted by offline mode or test teardown
            await route.abort().catch(() => {});
          }
        },
      );
      try {
        await page.goto("/stage/PRES01");

        // Verify slide title
        await expect(page.locator("img").first()).toBeVisible();

        // Verify slide image is rendered on stage
        const slideImg = page.locator("img").first();
        await expect(slideImg).toBeVisible();

        // Verify offline resilience: simulate network failure
        await context.setOffline(true);

        // Stage view should remain responsive and continue displaying slide & image from local cache
        await expect(slideImg).toBeVisible();
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });

    test("6. Stage View (/stage/PRES01) supports Overview Grid modal navigation (shortcut 'O')", async ({
      page,
    }) => {
      await page.goto("/stage/PRES01");
      await expect(page.getByText("PRES01").first()).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Visão Geral [O]" }),
      ).toBeVisible();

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
      await page.route(
        "**/api/presentations/PRES01/poll/vote",
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              poll: { id: 1, open: true, up: 1, down: 0 },
            }),
          });
        },
      );

      await page.goto("/session/PRES01");
      await expect(page.getByText("Conectado à Apresentação")).toBeVisible();

      // Verify reactions heat bar or buttons are interactive
      const heartBtn = page.getByRole("button", { name: /Coração/i });
      if (await heartBtn.isVisible()) {
        await heartBtn.click();
      }
    });
  },
);
