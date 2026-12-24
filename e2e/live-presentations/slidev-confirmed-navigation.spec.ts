import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { ARTIFACTS_DIR } from "../helpers/slidev-deck";
import {
  assertRealInfrastructureReady,
  ensureAdminSession,
  ensureSlidevSourceEnabled,
  publicBrowserContext,
  uniqueSuffix,
} from "../helpers/real-integration";

const fixtureZip = path.join(ARTIFACTS_DIR, "fixture", "fixture.meetstack.zip");

/**
 * Confirmed Slidev playback loop: the stage owns the runtime (host role) and
 * both the remote and the stage keyboard navigate through /playback, so the
 * server position, the stage counter and the remote stay in sync.
 */
test(
  "remote and stage navigation drive the Slidev runtime through confirmed playback",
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
    const contexts: Array<{ close: () => Promise<void> }> = [];
    try {
      const imported = await admin.api.post(
        `/api/presentations/import/slidev?title=ConfirmedNav-${uniqueSuffix()}`,
        {
          headers: {
            ...admin.mutatingHeaders(),
            "Content-Type": "application/zip",
          },
          data: fs.readFileSync(fixtureZip),
        },
      );
      const result = await imported.json();
      expect(imported.status(), String(result.code ?? "Slidev import")).toBe(
        201,
      );
      const deckId = result.id as string;
      const deckHostToken = result.hostToken as string;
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

      const stageContext = await publicBrowserContext(browser);
      contexts.push(stageContext);
      await stageContext.addInitScript(
        ([sessionCode, token]) => {
          localStorage.setItem(`meetstack_host_token_${sessionCode}`, token);
        },
        [code, hostToken] as [string, string],
      );
      const stage = await stageContext.newPage();
      await stage.goto(`/stage/${code}`);

      const remoteContext = await publicBrowserContext(browser);
      contexts.push(remoteContext);
      const remote = await remoteContext.newPage();
      await remote.goto(`/remote/${code}?token=${hostToken}`);

      const publicState = async () =>
        (await admin.api.get(`/api/presentations/${code}/public`)).json();

      // Registration executes a confirmed GO_TO_SLIDE, bumping revision to 1.
      await expect
        .poll(async () => (await publicState()).playback?.revision ?? 0, {
          timeout: 30_000,
        })
        .toBeGreaterThanOrEqual(1);

      const stageCounter = stage.locator(
        "aside[aria-label='Controles da Apresentação'] span.font-bold",
      );
      const remoteCounter = remote
        .locator("strong")
        .filter({ hasText: /^\d+$/ })
        .first();

      // Universal Audience QR Entry Page (Page 01/04): QR visible, Slidev runtime registered.
      await expect(stageCounter).toHaveText("01");
      await expect(stage.getByTestId("audience-welcome-screen")).toBeVisible();
      await expect(stage.getByText("Escaneie para Participar")).toBeVisible();
      // Lower boundary: Voltar is disabled on QR Entry and ArrowLeft is a silent no-op.
      await expect(
        remote.getByRole("button", { name: "Voltar", exact: true }),
      ).toBeDisabled();
      const revBeforeBack = (await publicState()).playback?.revision ?? 0;
      await stage.keyboard.press("ArrowLeft");
      await stage.keyboard.press("ArrowLeft");
      expect((await publicState()).currentSlideIndex).toBe(0);
      expect((await publicState()).playback?.revision).toBe(revBeforeBack);

      // 1st Remote "Avançar" -> exits QR Entry to original Slide 01 (Page 02/04) without consuming clicks.
      await remote
        .getByRole("button", { name: "Avançar", exact: true })
        .click();
      await expect
        .poll(async () => (await publicState()).currentSlideIndex, {
          timeout: 15_000,
        })
        .toBe(1);
      await expect(stageCounter).toHaveText("02");
      await expect(remoteCounter).toHaveText("2");
      await expect(stage.locator("iframe").first()).toBeVisible();
      await expect(
        stage
          .frameLocator("iframe")
          .first()
          .getByRole("heading", { name: "First" }),
      ).toBeVisible();

      // 2nd Remote "Avançar" -> original Slide 02 (Page 03/04, "Four clicks").
      await remote
        .getByRole("button", { name: "Avançar", exact: true })
        .click();
      await expect
        .poll(async () => (await publicState()).currentSlideIndex, {
          timeout: 15_000,
        })
        .toBe(2);
      await expect(stageCounter).toHaveText("03");
      await expect(remoteCounter).toHaveText("3");

      // BUG-02 regression: incremental v-clicks on original Slide 02 (4 v-clicks) must reveal DOM elements progressively.
      const slide2Frame = stage.frameLocator("iframe").first();
      await expect(
        slide2Frame.getByRole("heading", { name: "Four clicks" }),
      ).toBeVisible();
      const clickLabels = ["One", "Two", "Three", "Four"];
      for (let step = 1; step <= 4; step += 1) {
        await stage.keyboard.press("ArrowRight");
        await expect
          .poll(async () => (await publicState()).currentStepIndex, {
            timeout: 15_000,
          })
          .toBe(step);
        await expect(
          slide2Frame.getByText(clickLabels[step - 1]!, { exact: true }),
        ).toBeVisible();
      }
      await stage.keyboard.press("ArrowRight");
      await expect
        .poll(async () => (await publicState()).currentSlideIndex, {
          timeout: 15_000,
        })
        .toBe(3);
      await expect(stageCounter).toHaveText("04");
      await expect(remoteCounter).toHaveText("4");

      // Remote back -> confirmed runtime -> stage + server (back to Page 03/04).
      await remote.getByRole("button", { name: "Voltar", exact: true }).click();
      await expect
        .poll(async () => (await publicState()).currentSlideIndex, {
          timeout: 15_000,
        })
        .toBe(2);
      await expect(stageCounter).toHaveText("03");
      await expect(remoteCounter).toHaveText("3");

      await expect(stage.getByRole("alert")).toHaveCount(0);
      await expect(remote.getByRole("alert")).toHaveCount(0);

      await admin.api.post(`/api/presentations/${code}/end`, {
        headers: {
          ...admin.mutatingHeaders(),
          Authorization: `Bearer ${hostToken}`,
        },
      });
      await admin.api.delete(`/api/presentations/decks/${deckId}`, {
        headers: admin.mutatingHeaders(),
      });
    } finally {
      for (const context of contexts) await context.close().catch(() => {});
      await admin.api.dispose();
    }
  },
);
