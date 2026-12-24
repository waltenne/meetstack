import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { ARTIFACTS_DIR } from "../helpers/slidev-deck";
import {
  assertRealInfrastructureReady,
  ensureAdminSession,
  ensureSlidevSourceEnabled,
  publicBrowserContext,
} from "../helpers/real-integration";

const fixtureZip = path.join(ARTIFACTS_DIR, "fixture", "fixture.meetstack.zip");
const evidenceDir = path.join(ARTIFACTS_DIR, "audience-welcome-3.0");

test(
  "Slidev automatic title discovery (slide2.zip) -> library -> Studio -> Stage Welcome Screen 3.0 (1920x1080 & 1280x720)",
  { tag: "@real-integration" },
  async ({ browser, playwright }) => {
    test.skip(
      process.env.E2E_EXTERNAL_SERVERS !== "1",
      "Requires the real validation environment.",
    );
    test.skip(
      !fs.existsSync(fixtureZip),
      "Build the synthetic Slidev certification fixture first.",
    );

    await assertRealInfrastructureReady();
    const admin = await ensureAdminSession(playwright);
    await ensureSlidevSourceEnabled(admin);

    // 1-3. Use compiled Slidev fixture renamed to generic "slide2.zip" and import without title
    const zipBytes = fs.readFileSync(fixtureZip);
    const imported = await admin.api.post(
      "/api/presentations/import/slidev?filename=slide2.zip",
      {
        headers: {
          ...admin.mutatingHeaders(),
          "Content-Type": "application/zip",
        },
        data: zipBytes,
      },
    );
    const result = await imported.json();
    expect(imported.status(), String(result.code ?? "Slidev import")).toBe(201);

    // 4. Confirm detected title (not generic "slide2" or "Slidev")
    const detectedTitle = (result.deck?.title ?? result.title) as string;
    expect(detectedTitle).toBeTruthy();
    expect(detectedTitle.toLowerCase()).not.toContain("slide2");
    expect(result.slidev?.titleSource).toBeTruthy();

    const deckId = result.id as string;
    const deckHostToken = result.hostToken as string;

    // 5. Confirm persisted title & N+1 rule (fixture has 3 slides -> 4 with slide-0-qr)
    const deckRes = await admin.api.get(`/api/presentations/decks/${deckId}`, {
      headers: { Authorization: `Bearer ${deckHostToken}` },
    });
    expect(deckRes.status()).toBe(200);
    const persistedDeck = await deckRes.json();
    expect(persistedDeck.title).toBe(detectedTitle);
    expect(persistedDeck.slides.length).toBe(4);
    expect(persistedDeck.slides[0]?.id).toBe("slide-0-qr");

    const contexts: Array<{ close: () => Promise<void> }> = [];
    try {
      // 6-8. Start a session for the persisted deck
      const sessionRes = await admin.api.post("/api/presentations/sessions", {
        headers: {
          ...admin.mutatingHeaders(),
          Authorization: `Bearer ${deckHostToken}`,
        },
        data: { deckId },
      });
      expect(sessionRes.status()).toBe(201);
      const session = await sessionRes.json();
      const code = session.code as string;
      const hostToken = session.hostToken as string;

      // 9-10. Confirm title on Audience Welcome Screen 3.0 & validate N+1 + screenshots (1920x1080 & 1280x720)
      const stageContext = await publicBrowserContext(browser);
      contexts.push(stageContext);
      await stageContext.addInitScript(
        ([sessionCode, token]) => {
          localStorage.setItem(`meetstack_host_token_${sessionCode}`, token);
        },
        [code, hostToken] as [string, string],
      );
      const stage = await stageContext.newPage();
      fs.mkdirSync(evidenceDir, { recursive: true });

      for (const viewport of [
        { width: 1920, height: 1080, label: "1920x1080" },
        { width: 1280, height: 720, label: "1280x720" },
      ]) {
        await stage.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await stage.goto(`/stage/${code}`);

        const welcome = stage.getByTestId("audience-welcome-screen");
        await expect(welcome).toBeVisible({ timeout: 20_000 });
        await expect(welcome).toContainText(detectedTitle);
        await expect(welcome).toContainText(code);

        const qrContainer = stage.getByTestId("audience-welcome-qr-container");
        await expect(qrContainer).toBeVisible();
        const qrBox = await qrContainer.boundingBox();
        expect(qrBox).not.toBeNull();
        expect(qrBox!.x).toBeGreaterThanOrEqual(0);
        expect(qrBox!.y).toBeGreaterThanOrEqual(0);
        expect(qrBox!.x + qrBox!.width).toBeLessThanOrEqual(viewport.width);
        expect(qrBox!.y + qrBox!.height).toBeLessThanOrEqual(viewport.height);

        const codeContainer = stage.getByTestId(
          "audience-welcome-session-code",
        );
        await expect(codeContainer).toBeVisible();
        const codeBox = await codeContainer.boundingBox();
        expect(codeBox).not.toBeNull();
        expect(codeBox!.y).toBeGreaterThanOrEqual(qrBox!.y + qrBox!.height - 2);
        expect(codeBox!.y + codeBox!.height).toBeLessThanOrEqual(
          viewport.height,
        );

        await stage.screenshot({
          path: path.join(
            evidenceDir,
            `welcome-3.0-${viewport.label}-dark.png`,
          ),
        });
      }
    } finally {
      for (const ctx of contexts) await ctx.close();
    }
  },
);
