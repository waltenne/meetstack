import { test, expect } from "@playwright/test";
import path from "node:path";

const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  path.resolve(process.cwd(), "artifacts", "raffle-redesign");

test.describe("Live Raffle Redesign Visual & Responsive Verification", () => {
  test.beforeEach(async ({ page }) => {
    // Mock API endpoints
    await page.route("**/api/raffle/sessions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            code: "CQPK3C",
            hostToken:
              "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route("**/api/tunnel", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          enabled: false,
          mode: "disabled",
          isPublic: false,
          tunnelUrl: null,
          message: "Modo Local",
        }),
      });
    });

    await page.route("**/api/sessions/CQPK3C", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          publicCode: "CQPK3C",
          toolId: "live-raffle",
          status: "active",
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.route("**/api/raffle/CQPK3C/public", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "CQPK3C",
          title: "Sorteio ao Vivo",
          state: "open",
          totalParticipants: 5,
          currentRound: 0,
          allowRepeatWinners: false,
          registrationsOpen: true,
          maxWinnersPerDraw: 10,
          pendingDraw: null,
        }),
      });
    });

    await page.route("**/api/raffle/CQPK3C/history", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rounds: [] }),
      });
    });

    await page.route("**/api/raffle/CQPK3C/draw", async (route) => {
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

    await page.route("**/api/raffle/CQPK3C/reveal", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          roundNumber: 1,
          winners: [
            { id: "p1", name: "Ana Beatriz Ramos" },
            { id: "p2", name: "Lucas Fernandes" },
          ],
        }),
      });
    });
  });

  test("Desktop 1920x1080 capture above the fold", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/tools/raffle");
    await page.evaluate(() => {
      localStorage.setItem(
        "meetstack_host_session",
        JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "CQPK3C",
          hostToken:
            "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
        }),
      );
    });
    await page.reload();

    await expect(page.getByText("Sorteio ao vivo")).toBeVisible();
    await expect(page.getByText("CQPK3C")).toBeVisible();
    await expect(page.getByText("Escaneie para participar")).toBeVisible();
    await expect(page.getByText("participantes inscritos")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sortear" })).toBeVisible();

    // Verify minimalist fullscreen button exists
    const fullscreenButton = page.getByRole("button", { name: "Tela cheia" });
    await expect(fullscreenButton).toBeVisible();

    // Verify NO vertical scrollbar and NO horizontal scrollbar
    const scrollInfo = await page.evaluate(() => ({
      hasVerticalScroll:
        document.documentElement.scrollHeight > window.innerHeight,
      hasHorizontalScroll:
        document.documentElement.scrollWidth > window.innerWidth,
    }));
    expect(scrollInfo.hasVerticalScroll).toBe(false);
    expect(scrollInfo.hasHorizontalScroll).toBe(false);

    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "raffle-1920x1080.png"),
      fullPage: false,
    });

    // Test fullscreen toggle
    await fullscreenButton.click();
    await expect(
      page.getByRole("button", { name: "Sair da tela cheia" }),
    ).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "raffle-fullscreen.png"),
      fullPage: false,
    });

    // Exit fullscreen
    await page.getByRole("button", { name: "Sair da tela cheia" }).click();
    await expect(
      page.getByRole("button", { name: "Tela cheia" }),
    ).toBeVisible();
  });

  test("Desktop 1366x768 capture above the fold without scrollbars", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/tools/raffle");
    await page.evaluate(() => {
      localStorage.setItem(
        "meetstack_host_session",
        JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "CQPK3C",
          hostToken:
            "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
        }),
      );
    });
    await page.reload();

    await expect(page.getByText("Sorteio ao vivo")).toBeVisible();
    await expect(page.getByText("CQPK3C")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sortear" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Tela cheia" }),
    ).toBeVisible();

    // Verify NO vertical scrollbar on 1366x768
    const scrollInfo768 = await page.evaluate(() => ({
      hasVerticalScroll:
        document.documentElement.scrollHeight > window.innerHeight,
      hasHorizontalScroll:
        document.documentElement.scrollWidth > window.innerWidth,
    }));
    expect(scrollInfo768.hasVerticalScroll).toBe(false);
    expect(scrollInfo768.hasHorizontalScroll).toBe(false);

    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "raffle-1366x768.png"),
      fullPage: false,
    });
  });

  test("Mobile 360x740 responsive stacked capture", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/tools/raffle");
    await page.evaluate(() => {
      localStorage.setItem(
        "meetstack_host_session",
        JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "CQPK3C",
          hostToken:
            "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
        }),
      );
    });
    await page.reload();

    await expect(page.getByText("Sorteio ao vivo")).toBeVisible();
    await expect(page.getByText("CQPK3C")).toBeVisible();

    await page.waitForTimeout(600);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "raffle-360px.png"),
      fullPage: true,
    });
  });

  test("Winner Stage result reveal capture", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/tools/raffle");
    await page.evaluate(() => {
      localStorage.setItem(
        "meetstack_host_session",
        JSON.stringify({
          id: "11111111-1111-1111-1111-111111111111",
          code: "CQPK3C",
          hostToken:
            "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
        }),
      );
    });

    // Mock state as already drawn with winners
    await page.route("**/api/raffle/CQPK3C/history", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          rounds: [
            {
              id: "r1",
              roundNumber: 1,
              drawnAt: new Date().toISOString(),
              winners: [
                { id: "p1", name: "Ana Beatriz Ramos" },
                { id: "p2", name: "Lucas Fernandes" },
              ],
            },
          ],
        }),
      });
    });

    await page.reload();

    await expect(page.getByText("Ana Beatriz Ramos")).toBeVisible();
    await expect(page.getByText("Lucas Fernandes")).toBeVisible();

    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "raffle-winner-stage.png"),
      fullPage: false,
    });
  });
});
