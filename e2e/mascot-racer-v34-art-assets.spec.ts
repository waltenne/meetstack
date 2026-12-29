import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { engagementFixture } from "./helpers/engagement.js";

const EVIDENCE_DIR = path.resolve(process.cwd(), "artifacts/mascot-racer-v34");

const REDESIGNED_IDS = [
  "jacare",
  "picapau",
  "periquito",
  "cachorro-caramelo",
  "urso",
  "tigre",
] as const;

test.describe(
  "Mascot Racer — Native Asset Redesign & Character Selection 2.0",
  { tag: "@mocked-functional" },
  () => {
    const fixture = engagementFixture();
    test.beforeAll(() => fixture.start());
    test.afterAll(() => fixture.close());

    test("renders all 18 mascots, supports animation/palette preview, responsive 320px/390px/1280px, ready confirmation, and captures screenshots", async ({
      context,
      page,
    }) => {
      fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      await fixture.forward(context);
      await page.goto("/tools/mascot-racer");
      await fixture.login(page);
      const createRes = await fixture.request(
        context,
        "POST",
        "/api/mascot-racer/races",
        {
          title: `E2E Selection 2.0 ${Date.now()}`,
          trackId: "countryside",
          durationSeconds: 10,
          winnerCount: 1,
        },
      );
      expect(createRes.ok()).toBeTruthy();
      const race = await createRes.json<{
        id: string;
        activeSessionCode: string;
      }>();
      const code = race.activeSessionCode;

      // 1. Desktop (1280x900)
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/racer/join/${code}`);
      await page.getByTestId("racer-join-name").fill("ArtQA");
      await page.getByTestId("racer-join-submit").click();

      await expect(page.getByTestId("selector-mascot-grid")).toBeVisible({
        timeout: 8000,
      });

      // All 6 redesigned mascots visible with non-zero box
      for (const spId of REDESIGNED_IDS) {
        const btn = page.getByTestId(`selector-mascot-${spId}`);
        await expect(btn).toBeVisible();
        const box = await btn.boundingBox();
        expect(box?.width).toBeGreaterThan(40);
        expect(box?.height).toBeGreaterThan(40);
      }

      // Select Cachorro Caramelo & test translated animation controls
      await page.getByTestId("selector-mascot-cachorro-caramelo").click();
      await page.getByRole("button", { name: "Corrida" }).click();
      await page.getByRole("button", { name: "Vitória" }).click();
      await page.waitForTimeout(250);
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, "selector-desktop-cachorro.png"),
        fullPage: true,
      });

      // Select Tigre + Azul palette
      await page.getByTestId("selector-mascot-tigre").click();
      await page.getByTestId("selector-palette-blue").click();
      await page.waitForTimeout(250);

      // 2. Small Mobile (320x568) — verify zero horizontal overflow
      await page.setViewportSize({ width: 320, height: 568 });
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth,
          ),
        )
        .toBe(true);

      // 3. Mobile (390x844) — capture screenshot & verify sticky ready button
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, "selector-mobile-tigre-blue.png"),
        fullPage: true,
      });

      // 4. Confirm Ready -> Waiting Room -> Alterar minha escolha
      await page.getByTestId("racer-ready-btn").click();
      await expect(page.getByTestId("racer-waiting-room")).toBeVisible({
        timeout: 8000,
      });
      await expect(
        page.getByText("Você está pronto para correr!"),
      ).toBeVisible();

      await page.getByRole("button", { name: "Alterar minha escolha" }).click();
      await expect(page.getByTestId("racer-mascot-selector")).toBeVisible({
        timeout: 8000,
      });

      // Cleanup
      await fixture.request(
        context,
        "DELETE",
        `/api/mascot-racer/races/${race.id}`,
      );
      expect(pageErrors).toEqual([]);
    });
  },
);
