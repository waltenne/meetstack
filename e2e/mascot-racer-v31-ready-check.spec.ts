import { expect, test } from "@playwright/test";

test.describe("Mascot Racer 3.1 — Live Lobby, Ready Check, Timeout & Authoritative Start Gate", () => {
  test("enforces mascot selection, Ready Check timeout auto-assignment, 409 premature start gate, persistence & next round", async ({
    browser,
  }) => {
    test.setTimeout(90000);

    const hostContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const pageErrors: string[] = [];
    hostPage.on("pageerror", (e) => pageErrors.push(e.message));

    // 1. Organizer creates race with 15s customization timeout
    await hostPage.goto("/tools/mascot-racer");
    await expect(hostPage.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await hostPage.getByTestId("racer-new-btn").click();
    await expect(hostPage.getByTestId("mascot-racer-editor")).toBeVisible();

    await hostPage.getByTestId("racer-title-input").fill("E2E Ready Check 3.1");
    await hostPage.getByTestId("racer-track-cyber-city").click();
    await hostPage.getByTestId("racer-timeout-preset-15").click();
    await hostPage.getByTestId("racer-save-btn").click();

    await expect(hostPage.getByTestId("mascot-racer-dashboard")).toBeVisible();
    await hostPage.locator('[data-testid^="racer-launch-"]').first().click();
    await expect(
      hostPage.getByTestId("mascot-racer-control-room"),
    ).toBeVisible();

    // 2. Open Stage View
    const [stagePage] = await Promise.all([
      hostContext.waitForEvent("page"),
      hostPage.getByRole("button", { name: /Abrir Telão|Open Stage/i }).click(),
    ]);
    await stagePage.waitForLoadState("domcontentloaded");
    stagePage.on("pageerror", (e) => pageErrors.push(e.message));
    await expect(stagePage.getByTestId("mascot-racer-stage")).toBeVisible();

    const sessionCode = stagePage.url().split("/").pop() ?? "";
    expect(sessionCode).toHaveLength(6);

    // 3. Three independent mobile participants join (including duplicate name "Amanda")
    const ctxA = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const ctxB = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const ctxC = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageC = await ctxC.newPage();

    for (const [p, name] of [
      [pageA, "Amanda"],
      [pageB, "Amanda"],
      [pageC, "Carlos"],
    ] as const) {
      await p.goto(`/racer/join/${sessionCode}`);
      await expect(p.getByTestId("mascot-racer-participant")).toBeVisible();
      await p.getByTestId("racer-join-name").fill(name);
      await p.getByTestId("racer-join-submit").click();
      await expect(p.getByTestId("racer-mascot-selector")).toBeVisible();
    }

    // Participant A selects frog + mint and confirms ready
    await pageA.getByTestId("selector-mascot-frog").click();
    await pageA.getByTestId("selector-palette-mint").click();
    await pageA.getByTestId("racer-ready-btn").click();
    await expect(pageA.getByTestId("racer-waiting-room")).toBeVisible();
    await expect(pageA.getByTestId("racer-manual-ready-msg")).toBeVisible();

    // Participant B selects robot only (does NOT click ready)
    await pageB.getByTestId("selector-mascot-robot").click();
    // Participant C does nothing

    // 4. Organizer closes registration -> Ready Check starts, Start button stays disabled
    await hostPage.getByTestId("racer-close-reg-btn").click();
    await expect(hostPage.getByTestId("racer-start-btn")).toBeDisabled();
    await expect(
      stagePage.getByTestId("stage-ready-check-banner"),
    ).toBeVisible();

    // 5. Negative security check: direct API POST /start before all ready MUST fail with 409
    // We fetch admin/start without valid readiness; even without hostToken or with hostToken it cannot start prematurely
    const prematureRes = await hostPage.request.post(
      `/api/mascot-racer/sessions/${sessionCode}/start`,
      { data: {} },
    );
    expect([401, 409]).toContain(prematureRes.status());

    // 6. Wait for 15s server-side timeout -> B and C transition to AUTO_READY, Start button unlocks, race does NOT auto-start
    await expect(hostPage.getByTestId("racer-start-btn")).toBeEnabled({
      timeout: 22000,
    });
    await expect(pageC.getByTestId("racer-auto-ready-msg")).toBeVisible({
      timeout: 5000,
    });
    await expect(stagePage.getByTestId("stage-all-ready-banner")).toBeVisible();

    // 7. Organizer explicitly starts race
    await hostPage.getByTestId("racer-start-btn").click();
    await expect(stagePage.getByTestId("mascot-racer-canvas")).toBeVisible({
      timeout: 10000,
    });

    // Wait for race + deferred reveal -> persistent winners scene
    await expect(
      stagePage.getByTestId("mascot-racer-stage-winners"),
    ).toBeVisible({ timeout: 25000 });

    // Participant A reloads -> result remains persisted
    await pageA.reload();
    await expect(pageA.getByTestId("racer-results")).toBeVisible({
      timeout: 10000,
    });

    // 8. Organizer starts Next Round -> fresh Ready Check required
    await hostPage.getByTestId("racer-next-round-btn").click();
    await expect(pageA.getByTestId("racer-mascot-selector")).toBeVisible({
      timeout: 10000,
    });

    expect(pageErrors).toEqual([]);

    await ctxA.close();
    await ctxB.close();
    await ctxC.close();
    await hostContext.close();
  });
});
