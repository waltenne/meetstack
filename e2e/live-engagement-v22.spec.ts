import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Live Engagement 2.2 — Word Cloud & Quiz Fixes E2E", () => {
  const api = buildServer();

  test.beforeAll(async () => {
    await api.ready();
  });

  test.afterAll(async () => {
    await api.close();
  });

  async function forwardApi(context: BrowserContext) {
    await context.route("**/api/**", async (route: Route) => {
      const req = route.request();
      const url = new URL(req.url());
      const res = await api.inject({
        method: req.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
        url: `${url.pathname}${url.search}`,
        headers: req.headers(),
        payload: req.postData() ?? undefined,
      });
      await route.fulfill({
        status: res.statusCode,
        headers: res.headers as Record<string, string>,
        body: res.rawPayload,
      });
    });
  }

  test("Full Word Cloud flow: Hub -> Create -> Publish -> Session -> Stage & 2 Participants -> Merge -> Bubble/Ranking -> Finish & Export", async ({
    browser,
  }) => {
    const hostCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const stageCtx = await browser.newContext();
    const p1Ctx = await browser.newContext();
    const p2Ctx = await browser.newContext();

    await Promise.all([
      forwardApi(hostCtx),
      forwardApi(stageCtx),
      forwardApi(p1Ctx),
      forwardApi(p2Ctx),
    ]);

    const hostPage = await hostCtx.newPage();
    const stagePage = await stageCtx.newPage();
    const p1Page = await p1Ctx.newPage();
    const p2Page = await p2Ctx.newPage();

    // 1. Live Interactions Hub -> Word Cloud Dashboard
    await hostPage.goto("/tools/live-interactions");
    await expect(
      hostPage.getByRole("heading", { name: "Interações ao vivo" }),
    ).toBeVisible();
    await hostPage
      .getByRole("button", { name: /Acessar Nuvem de palavras/i })
      .click();
    await expect(
      hostPage.getByRole("heading", { name: "Nuvens de palavras" }),
    ).toBeVisible();

    // 2. Create Word Cloud
    await hostPage
      .getByRole("button", { name: /Nova nuvem/i })
      .first()
      .click();
    await hostPage
      .getByPlaceholder(/Tecnologias do Futuro/i)
      .fill("E2E Word Cloud");
    await hostPage
      .getByPlaceholder(/Qual tecnologia você mais deseja aprender/i)
      .fill("Qual tecnologia você mais usa?");
    await hostPage.getByRole("button", { name: /Criar e editar/i }).click();

    // 3. Publish & Start Session
    await expect(hostPage.getByLabel("Título da atividade")).toHaveValue(
      "E2E Word Cloud",
    );
    await hostPage.getByRole("button", { name: /Publicar/i }).click();
    await hostPage.getByRole("button", { name: /Iniciar sessão/i }).click();

    // 4. Extract Join Code & open Stage
    const stageHref = await hostPage
      .getByRole("link", { name: /Abrir telão/i })
      .getAttribute("href");
    const match = stageHref?.match(/\/wc-stage\/([A-Z0-9]{6})/);
    expect(match).not.toBeNull();
    const joinCode = match![1]!;

    await stagePage.goto(`/interactions/wc-stage/${joinCode}`);
    await expect(
      stagePage.getByRole("heading", { name: joinCode }),
    ).toBeVisible();

    // 5. Open collection
    await hostPage.getByRole("button", { name: /Abrir coleta/i }).click();

    // 6. Participants join & submit
    await p1Page.goto(`/interactions/wc/${joinCode}`);
    await p1Page.getByRole("button", { name: /^Entrar$/i }).click();
    await p1Page.getByPlaceholder("Digite sua resposta...").fill("Kubernetes");
    await p1Page.getByRole("button", { name: /Enviar resposta/i }).click();
    await expect(p1Page.getByText(/adicionada à nuvem/i)).toBeVisible();

    await p2Page.goto(`/interactions/wc/${joinCode}`);
    await p2Page.getByRole("button", { name: /^Entrar$/i }).click();
    await p2Page.getByPlaceholder("Digite sua resposta...").fill("kubernetes");
    await p2Page.getByRole("button", { name: /Enviar resposta/i }).click();

    // 7. Verify aggregated term on Stage (Kubernetes (2)) & switch to Bolhas / Ranking
    await expect(stagePage.getByText(/Kubernetes \(2\)/i)).toBeVisible();
    await hostPage.getByRole("button", { name: /^Bolhas$/i }).click();
    await hostPage.getByRole("button", { name: /^Ranking$/i }).click();

    // 8. Finish & Results
    await hostPage.getByRole("button", { name: /Encerrar sessão/i }).click();
    await expect(hostPage.getByText(/CSV Termos/i)).toBeVisible();

    await Promise.all([
      hostCtx.close(),
      stageCtx.close(),
      p1Ctx.close(),
      p2Ctx.close(),
    ]);
  });

  test("Quiz Builder has zero outer page scrollbar at 1440x900 and supports True/False", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await forwardApi(ctx);
    const page = await ctx.newPage();

    await page.goto("/tools/live-interactions?tool=quiz");
    await page
      .getByRole("button", { name: /Novo quiz/i })
      .first()
      .click();
    await page
      .getByPlaceholder(/DevOps & Kubernetes Challenge/i)
      .fill("Quiz No Scroll");
    await page.getByRole("button", { name: /Criar e editar/i }).click();
    await expect(page.getByLabel("Título do quiz")).toBeVisible();

    // Verify no outer page vertical or horizontal scrollbar!
    const hasOuterScroll = await page.evaluate(
      () =>
        document.documentElement.scrollHeight > window.innerHeight ||
        document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOuterScroll).toBe(false);

    // Add True/False via Question Type Picker
    await page.getByRole("button", { name: /^Adicionar$/i }).click();
    await page.getByRole("button", { name: /Verdadeiro ou falso/i }).click();
    await expect(page.getByPlaceholder("Alternativa A")).toHaveValue(
      "Verdadeiro",
    );
    await expect(page.getByPlaceholder("Alternativa B")).toHaveValue("Falso");

    await ctx.close();
  });
});
