import { expect, test } from "@playwright/test";

test.describe("Mascot Racer 3.2 — Simplified Builder, Native Catalog & Upload Deprecation", () => {
  test("removes admin mascot/upload UI, enforces 410 on deprecated upload API, and provides 2-col Race Builder with track preview", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/tools/mascot-racer");
    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();

    // Custom upload section must NOT exist
    await expect(page.getByText("Mascotes personalizados")).toHaveCount(0);
    await expect(page.getByText("Enviar mascote")).toHaveCount(0);

    // Deprecated upload POST endpoint must return 410 Gone
    const uploadRes = await page.request.post("/api/mascot-racer/mascots", {
      data: {
        name: "Blocked",
        mimeType: "image/png",
        imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      },
    });
    expect(uploadRes.status()).toBe(410);

    // Open Race Builder
    await page.getByTestId("racer-new-btn").click();
    await expect(page.getByTestId("mascot-racer-editor")).toBeVisible();

    // Admin mascot/palette/legacy-theme selectors must NOT exist
    await expect(page.getByText("Tema legado")).toHaveCount(0);
    await expect(page.getByText("Mascote único")).toHaveCount(0);

    // Track selector thumbnails & Live Preview must be visible
    await expect(page.getByTestId("racer-track-countryside")).toBeVisible();
    await expect(page.getByTestId("racer-track-beach")).toBeVisible();
    await expect(page.getByTestId("mascot-racer-canvas")).toBeVisible();

    // Select Beach scenario and create race
    await page.getByTestId("racer-title-input").fill("E2E Praia Tropical 3.2");
    await page.getByTestId("racer-track-beach").click();
    await page.getByTestId("racer-save-btn").click();

    await expect(page.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await expect(
      page.getByText("E2E Praia Tropical 3.2").first(),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
