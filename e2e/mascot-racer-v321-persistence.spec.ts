import { expect, test } from "@playwright/test";

test.describe("Mascot Racer 3.2.1 — Persistent Race Sessions, Stable Join Code & Live Lobby", () => {
  test("preserves join code and participants across F5 reload, navigation, registration toggle, and invalidates code on delete", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/tools/mascot-racer");
    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();

    // 1. Create a new race
    const raceTitle = `E2E Persistência ${Date.now()}`;
    await page.getByTestId("racer-new-btn").click();
    await expect(page.getByTestId("mascot-racer-editor")).toBeVisible();
    await page.getByTestId("racer-title-input").fill(raceTitle);
    await page.getByTestId("racer-save-btn").click();

    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await expect(page.getByText(raceTitle)).toBeVisible();

    // Find created race via API so we have its exact ID & permanent code
    const listRes = await page.request.get("/api/mascot-racer/races");
    expect(listRes.ok()).toBeTruthy();
    const listData = (await listRes.json()) as {
      races: Array<{
        id: string;
        title: string;
        activeSessionCode: string | null;
        participantCount: number;
      }>;
    };
    const created = listData.races.find((r) => r.title === raceTitle);
    expect(created).toBeDefined();
    expect(created?.activeSessionCode).toMatch(/^[A-Z0-9]{6}$/);
    const raceId = created!.id;
    const initialCode = created!.activeSessionCode!;

    // Dashboard card shows the permanent code badge
    await expect(page.getByTestId(`racer-code-${raceId}`)).toHaveText(
      `#${initialCode}`,
    );

    // 2. Open Control Room — empty lobby prompt is visible
    await page.getByTestId(`racer-launch-${raceId}`).click();
    await expect(page.getByTestId("mascot-racer-control-room")).toBeVisible();
    await expect(page.getByTestId("mascot-racer-session-code")).toHaveText(
      `#${initialCode}`,
    );
    await expect(page.getByTestId("mascot-racer-empty-lobby")).toBeVisible();

    // 3. Join 2 participants via API and verify live lobby updates without reload
    const join1 = await page.request.post(
      `/api/mascot-racer/sessions/${initialCode}/join`,
      { data: { name: "Amanda" } },
    );
    expect(join1.ok()).toBeTruthy();
    const join2 = await page.request.post(
      `/api/mascot-racer/sessions/${initialCode}/join`,
      { data: { name: "Bruno" } },
    );
    expect(join2.ok()).toBeTruthy();

    await expect(page.getByTestId("mascot-racer-empty-lobby")).toHaveCount(0, {
      timeout: 8000,
    });
    await expect(page.getByText("2 competidores")).toBeVisible({
      timeout: 8000,
    });

    // 4. Return to Dashboard, press F5 (reload), and verify persistence
    await page.getByRole("button", { name: "Voltar" }).click();
    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await expect(page.getByTestId(`racer-code-${raceId}`)).toHaveText(
      `#${initialCode}`,
    );
    await expect(page.getByTestId(`racer-card-${raceId}`)).toContainText(
      "2 competidores",
    );

    // 5. Re-open Control Room and verify exact same code and participants
    await page.getByTestId(`racer-launch-${raceId}`).click();
    await expect(page.getByTestId("mascot-racer-control-room")).toBeVisible();
    await expect(page.getByTestId("mascot-racer-session-code")).toHaveText(
      `#${initialCode}`,
    );
    await expect(page.getByText("2 competidores")).toBeVisible();

    // 6. Close and reopen registration preserves participants
    await page.getByTestId("racer-close-reg-btn").click();
    await expect(page.getByTestId("racer-reopen-reg-btn")).toBeVisible({
      timeout: 8000,
    });
    await page.getByTestId("racer-reopen-reg-btn").click();
    await expect(page.getByTestId("racer-close-reg-btn")).toBeVisible({
      timeout: 8000,
    });
    await expect(page.getByText("2 competidores")).toBeVisible();

    // 7. Return to Dashboard, delete race, and confirm code is invalidated (404)
    await page.getByRole("button", { name: "Voltar" }).click();
    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByTestId(`racer-delete-${raceId}`).click();
    await expect(page.getByTestId(`racer-card-${raceId}`)).toHaveCount(0, {
      timeout: 8000,
    });

    const deletedPublicRes = await page.request.get(
      `/api/mascot-racer/sessions/${initialCode}/public`,
    );
    expect(deletedPublicRes.status()).toBe(404);

    expect(pageErrors).toEqual([]);
  });
});
