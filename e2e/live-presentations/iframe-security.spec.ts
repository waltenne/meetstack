import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import {
  ARTIFACTS_DIR,
  HOST_HTML,
  hostUrl,
  startDeckServer,
  type DeckServer,
} from "../helpers/slidev-deck";
import {
  assertRealInfrastructureReady,
  ensureAdminSession,
  ensureSlidevSourceEnabled,
  REAL_API_URL,
  uniqueSuffix,
} from "../helpers/real-integration";

const fixtureDir = path.join(ARTIFACTS_DIR, "fixture", "dist");
const fixtureZip = path.join(ARTIFACTS_DIR, "fixture", "fixture.meetstack.zip");
const channel = "certification";
const nonce = "synthetic-fixture";
type BridgeEvent = {
  version: string;
  channelId: string;
  nonce: string;
  type: string;
  payload?: {
    commandId?: string;
    state?: { currentSlide: number; currentStep: number; totalSteps: number };
  };
};

async function events(page: Page): Promise<BridgeEvent[]> {
  return page.evaluate(() => Reflect.get(window, "__bridgeEvents"));
}

async function send(
  page: Page,
  type: string,
  payload = {},
  overrides = {},
): Promise<string> {
  return page.evaluate(
    ({ type, payload, overrides }) =>
      Reflect.get(window, "__send")(type, payload, overrides),
    { type, payload, overrides },
  );
}

async function waitForReady(page: Page) {
  await expect
    .poll(() => events(page), { timeout: 15_000 })
    .toContainEqual(
      expect.objectContaining({
        type: "BRIDGE_READY",
        version: "1.1.0",
        channelId: channel,
        nonce,
        origin: "null",
        sourceMatches: true,
      }),
    );
}

async function waitForAck(page: Page, commandId: string) {
  await expect
    .poll(
      async () =>
        (await events(page)).find(
          (event) =>
            event.type === "COMMAND_ACK" &&
            event.payload?.commandId === commandId,
        ),
      { timeout: 5_000 },
    )
    .toBeDefined();
  return (await events(page)).find(
    (event) =>
      event.type === "COMMAND_ACK" && event.payload?.commandId === commandId,
  )!;
}

async function probeIsolation(page: Page) {
  const iframe = page.locator("iframe#deck");
  await expect(iframe).toHaveAttribute("sandbox", "allow-scripts");
  await expect(iframe).toHaveAttribute("allow", "fullscreen");
  await page.evaluate(() => localStorage.setItem("host-probe", "host-only"));
  const isolation = await page
    .frameLocator("iframe#deck")
    .locator("html")
    .evaluate(() => {
      function attempt(action: () => unknown) {
        try {
          action();
          return "allowed";
        } catch (error) {
          return (error as Error).name;
        }
      }
      return {
        parentDocument: attempt(() => window.parent.document.body),
        parentStorage: attempt(() =>
          window.parent.localStorage.getItem("host-probe"),
        ),
        parentWrite: attempt(() =>
          window.parent.localStorage.setItem("host-probe", "changed"),
        ),
        ownStorage: attempt(() => {
          localStorage.setItem("iframe-probe", "iframe-only");
          if (localStorage.getItem("iframe-probe") !== "iframe-only")
            throw new Error("read mismatch");
          localStorage.removeItem("iframe-probe");
        }),
      };
    });
  expect(isolation.parentDocument).toBe("SecurityError");
  expect(isolation.parentStorage).toBe("SecurityError");
  expect(isolation.parentWrite).toBe("SecurityError");
  expect(await page.evaluate(() => localStorage.getItem("host-probe"))).toBe(
    "host-only",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("iframe-probe")),
  ).toBeNull();
  expect(isolation.ownStorage).toBe("allowed");
}

test.describe("Slidev native integration — iframe security and runtime probe", () => {
  test.skip(
    !fs.existsSync(path.join(fixtureDir, "index.html")),
    "Build the synthetic Slidev certification fixture first.",
  );
  let server: DeckServer;
  let consoleMessages: Array<{ type: string; text: string }>;
  let pageErrors: string[];
  test.beforeEach(async ({ page }) => {
    consoleMessages = [];
    pageErrors = [];
    page.on("console", (message) =>
      consoleMessages.push({ type: message.type(), text: message.text() }),
    );
    page.on("pageerror", (error) => pageErrors.push(error.message));
    server = await startDeckServer({ rootDir: fixtureDir });
    await page.goto(hostUrl(server, { channel, nonce }));
  });
  test.afterEach(async () => {
    await server.close();
  });

  test("probes iframe sandbox and origin isolation", async ({ page }) => {
    await probeIsolation(page);
  });

  test("probes Slidev Bridge handshake, navigation and reconnect", async ({
    page,
  }) => {
    await waitForReady(page);
    await waitForAck(page, await send(page, "PING"));
    const initial = await waitForAck(
      page,
      await send(page, "GO_TO_SLIDE", { slide: 2 }),
    );
    expect(initial.payload?.state?.currentSlide).toBe(2);
    await expect
      .poll(async () => {
        const current = await waitForAck(page, await send(page, "GET_STATE"));
        return current.payload?.state?.totalSteps;
      })
      .toBe(4);
    for (let step = 1; step <= 4; step++) {
      const next = await waitForAck(page, await send(page, "NEXT_STEP"));
      expect(next.payload?.state).toMatchObject({
        currentSlide: 2,
        currentStep: step,
      });
    }
    await expect
      .poll(() => events(page))
      .toContainEqual(
        expect.objectContaining({
          type: "STATE_CHANGED",
          payload: expect.objectContaining({
            state: expect.objectContaining({ currentSlide: 2, currentStep: 4 }),
          }),
        }),
      );
    const last = await waitForAck(page, await send(page, "NEXT_STEP"));
    expect(last.payload?.state?.currentSlide).toBe(3);
    const previous = await waitForAck(page, await send(page, "PREVIOUS_STEP"));
    expect(previous.payload?.state).toMatchObject({
      currentSlide: 2,
      currentStep: 4,
    });
    const rewind = await waitForAck(page, await send(page, "PREVIOUS_STEP"));
    expect(rewind.payload?.state).toMatchObject({
      currentSlide: 2,
      currentStep: 3,
    });
    await page.reload();
    await waitForReady(page);
    await waitForAck(page, await send(page, "GET_STATE"));
  });

  test("rejects incorrect channel, nonce and protocol version", async ({
    page,
  }) => {
    await waitForReady(page);
    const wrongIds = [
      await send(page, "GET_STATE", {}, { channelId: "wrong" }),
      await send(page, "GET_STATE", {}, { nonce: "wrong" }),
      await send(page, "GET_STATE", {}, { version: "1.0.0" }),
    ];
    await page.evaluate(() => {
      const sibling = document.createElement("iframe");
      sibling.id = "foreign-source";
      document.body.appendChild(sibling);
    });
    await page
      .frameLocator("#foreign-source")
      .locator("html")
      .evaluate(
        (_el, { channel, nonce }) => {
          window.parent.frames[0]!.postMessage(
            {
              protocol: "meetstack-slidev-bridge",
              version: "1.1.0",
              kind: "command",
              channelId: channel,
              nonce,
              type: "GET_STATE",
              messageId: "foreign-source",
              payload: {},
              timestamp: Date.now(),
            },
            "*",
          );
        },
        { channel, nonce },
      );
    wrongIds.push("foreign-source");
    await waitForAck(page, await send(page, "GET_STATE"));
    expect(
      (await events(page)).filter((event) =>
        wrongIds.includes(event.payload?.commandId ?? ""),
      ),
    ).toEqual([]);
  });

  test("captures runtime exceptions from initialization", async ({
    page,
  }, testInfo) => {
    await waitForReady(page);
    await testInfo.attach("runtime-console", {
      body: JSON.stringify(consoleMessages),
      contentType: "application/json",
    });
    expect(pageErrors).toEqual([]);
    expect(
      consoleMessages.filter(
        ({ type, text }) =>
          type === "error" &&
          /(?:TypeError|SecurityError|Permissions policy violation)/.test(text),
      ),
    ).toEqual([]);
  });
});

test(
  "imports the synthetic Slidev bundle and confirms the isolated runtime through the real API",
  { tag: "@real-integration" },
  async ({ page, playwright }) => {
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
    try {
      const imported = await admin.api.post(
        `/api/presentations/import/slidev?title=Certification-${uniqueSuffix()}`,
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
      expect(result.slidev).toMatchObject({
        slidevVersion: "53.2.0",
        slideCount: 3,
        hasBridge: true,
      });
      const runtime = (result.deck.slides.find(
        (s: { externalEmbedUrl?: string }) => s.externalEmbedUrl,
      )?.externalEmbedUrl ?? "") as string;
      const url = new URL("/__slidev-certification-host", REAL_API_URL);
      url.searchParams.set("deck", runtime);
      url.searchParams.set("ch", channel);
      url.searchParams.set("nonce", nonce);
      await page.route(
        `${REAL_API_URL}/__slidev-certification-host?*`,
        (route) =>
          route.fulfill({
            contentType: "text/html",
            body: HOST_HTML,
          }),
      );
      const responsePromise = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname ===
          new URL(runtime, REAL_API_URL).pathname,
      );
      await page.goto(url.toString());
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      expect(response.headers()["content-security-policy"]).toMatch(
        /^sandbox allow-scripts;/,
      );
      await waitForReady(page);
      await probeIsolation(page);
      await waitForAck(page, await send(page, "PING"));
      const state = await waitForAck(
        page,
        await send(page, "GO_TO_SLIDE", { slide: 3 }),
      );
      expect(state.payload?.state?.currentSlide).toBe(3);
    } finally {
      await admin.api.dispose();
    }
  },
);
