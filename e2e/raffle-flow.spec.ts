import { test, expect } from "@playwright/test";

test.describe("Live Raffle Interactive Flow", () => {
  test.beforeEach(async ({ page }) => {
    // Mock API endpoints for deterministic E2E test
    await page.route("**/api/raffle/sessions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            code: "MEET26",
            hostToken:
              "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route("**/api/sessions/MEET26", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          publicCode: "MEET26",
          toolId: "live-raffle",
          status: "active",
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.route("**/api/raffle/MEET26/public", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "MEET26",
          title: "Sorteio de Teste E2E",
          state: "registering",
          totalParticipants: 12,
          currentRound: 0,
          allowRepeatWinners: false,
          registrationsOpen: true,
          maxWinnersPerDraw: 1,
          pendingDraw: null,
        }),
      });
    });

    await page.route("**/api/raffle/MEET26/history", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rounds: [] }),
      });
    });

    await page.route("**/api/raffle/MEET26/participants", async (route) => {
      if (route.request().method() === "POST") {
        const payload = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "22222222-2222-2222-2222-222222222222",
            name: payload.name || "Participante Teste",
            created: true,
            totalParticipants: 13,
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route("**/api/raffle/MEET26/registration", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "MEET26",
          title: "Sorteio de Teste E2E",
          state: "idle",
          totalParticipants: 12,
          currentRound: 0,
          allowRepeatWinners: false,
          registrationsOpen: false,
          maxWinnersPerDraw: 1,
          pendingDraw: null,
        }),
      });
    });

    await page.route("**/api/raffle/MEET26/draw", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          roundNumber: 1,
          drawnAt: new Date().toISOString(),
          revealAt: new Date(Date.now() + 5000).toISOString(),
        }),
      });
    });

    await page.route("**/api/raffle/MEET26/reveal", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          roundNumber: 1,
          winners: [
            {
              id: "22222222-2222-2222-2222-222222222222",
              name: "Mariana Silva",
            },
          ],
        }),
      });
    });

    await page.route("**/api/raffle/MEET26/result*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          participantId: "22222222-2222-2222-2222-222222222222",
          hasWon: true,
          rounds: [
            {
              roundNumber: 1,
              won: true,
              revealedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });
  });

  test("should complete host session creation and display session code", async ({
    page,
  }) => {
    // Clear localStorage to start fresh
    await page.goto("/tools/live-raffle");
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Verify session code displayed prominently on Telão
    await expect(
      page.getByText("MEET26", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.locator("text=/Escaneie para participar|Participe pelo Celular/"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Sortear" })).toBeVisible();
  });

  test("should allow participant registration via direct /session/:code link", async ({
    page,
  }) => {
    await page.goto("/session/MEET26");

    // Verify participant view loaded
    await expect(page.locator("input[value='MEET26']")).toBeVisible();

    // Fill participant registration
    await page.fill("input[placeholder*='Ana']", "Carlos Eduardo");
    await page.getByRole("button", { name: "Entrar no Sorteio" }).click();

    // Verify confirmation
    await expect(
      page.locator("text=/Você está participando|Inscrição Confirmada/"),
    ).toBeVisible();
    await expect(page.locator("text=Carlos Eduardo")).toBeVisible();
  });

  test("should render standalone stage view for projector on /stage/:code", async ({
    page,
  }) => {
    await page.goto("/stage/MEET26");

    // Verify stage displays session code and title
    await expect(
      page.getByText("MEET26", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.locator("text=/Escaneie para participar|Participe pelo Celular/"),
    ).toBeVisible();
    await expect(
      page
        .locator("text=/inscrito|inscritos|Aguardando participantes/")
        .first(),
    ).toBeVisible();
  });

  test("should trigger draw countdown on telão", async ({ page }) => {
    await page.goto("/tools/live-raffle");

    // Set host session in localStorage
    await page.evaluate(() => {
      localStorage.setItem(
        "meetstack_host_session",
        JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "MEET26",
          hostToken: "mock-token",
        }),
      );
    });
    await page.reload();

    // Verify session loaded
    await expect(
      page.getByText("MEET26", { exact: true }).first(),
    ).toBeVisible();

    // Trigger Draw
    await page.getByRole("button", { name: "Sortear" }).click();

    // Verify drawing action / countdown triggered
    await expect(
      page
        .getByRole("button", { name: "Sorteando" })
        .or(page.getByText("Sorteio iniciado")),
    ).toBeVisible();
  });
});
