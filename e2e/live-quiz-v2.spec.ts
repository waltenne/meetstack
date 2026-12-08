import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";

test.describe("Live Quiz 2.0 — Real Full-Stack E2E", () => {
  const api = buildServer();

  test.beforeAll(async () => {
    await api.ready();
  });

  test.afterAll(async () => {
    await api.close();
  });

  async function forwardApiToRealServer(context: BrowserContext) {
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

  test("Admin creates, builds, publishes, runs live quiz with Stage & 2 Participants, views results & exports", async ({
    browser,
  }) => {
    const hostCtx = await browser.newContext();
    const stageCtx = await browser.newContext();
    const p1Ctx = await browser.newContext();
    const p2Ctx = await browser.newContext();

    await Promise.all([
      forwardApiToRealServer(hostCtx),
      forwardApiToRealServer(stageCtx),
      forwardApiToRealServer(p1Ctx),
      forwardApiToRealServer(p2Ctx),
    ]);

    const hostPage = await hostCtx.newPage();
    const stagePage = await stageCtx.newPage();
    const p1Page = await p1Ctx.newPage();
    const p2Page = await p2Ctx.newPage();

    // 1. Host opens Quiz Dashboard via Live Interactions Hub
    await hostPage.goto("/tools/live-interactions?tool=quiz");
    await expect(
      hostPage.getByRole("heading", { name: "Quizzes" }),
    ).toBeVisible();

    // 2. Host creates a new quiz
    await hostPage.getByRole("button", { name: /Novo quiz/i }).click();
    await hostPage
      .getByPlaceholder(/DevOps & Kubernetes Challenge/i)
      .fill("E2E Live Quiz 2.0");
    await hostPage.getByRole("button", { name: /Criar e editar/i }).click();

    // 3. Quiz Builder: configure Q1 (Single Choice)
    await expect(hostPage.getByLabel("Título do quiz")).toHaveValue(
      "E2E Live Quiz 2.0",
    );
    await hostPage
      .getByPlaceholder("Digite o enunciado da pergunta...")
      .fill("Qual comando lista pods no Kubernetes?");
    await hostPage.getByPlaceholder("Alternativa A").fill("kubectl get pods");
    await hostPage.getByPlaceholder("Alternativa B").fill("docker ps");

    // Save & Publish
    await hostPage.getByRole("button", { name: /^Salvar$/i }).click();
    await hostPage.getByRole("button", { name: /^Publicar$/i }).click();

    // 4. Start Session -> Lobby
    await hostPage.getByRole("button", { name: /Iniciar sessão/i }).click();
    await expect(hostPage.getByText(/Código de entrada/i)).toBeVisible();

    // Extract 6-char join code from Stage link href
    const stageHref = await hostPage
      .getByRole("link", { name: /Abrir Telão/i })
      .getAttribute("href");
    const match = stageHref?.match(/\/stage\/([A-Z0-9]{6})/);
    expect(match).not.toBeNull();
    const joinCode = match![1]!;

    // 5. Stage opens /interactions/stage/:code
    await stagePage.goto(`/interactions/stage/${joinCode}`);
    await expect(
      stagePage.getByRole("heading", { name: joinCode }),
    ).toBeVisible();

    // 6. Participants join by name only
    await p1Page.goto(`/interactions/session/${joinCode}`);
    await p1Page.getByLabel("Seu nome").fill("Ana");
    await p1Page.getByRole("button", { name: /^Entrar$/i }).click();
    await expect(p1Page.getByText(/Ana/i).first()).toBeVisible();

    await p2Page.goto(`/interactions/session/${joinCode}`);
    await p2Page.getByLabel("Seu nome").fill("Bruno");
    await p2Page.getByRole("button", { name: /^Entrar$/i }).click();
    await expect(p2Page.getByText(/Bruno/i).first()).toBeVisible();

    // 7. Host starts quiz & opens question
    await hostPage.getByRole("button", { name: /Iniciar quiz/i }).click();
    await hostPage.getByRole("button", { name: /Iniciar pergunta/i }).click();

    // 8. Participants see question & submit answers
    await expect(
      p1Page.getByText("Qual comando lista pods no Kubernetes?"),
    ).toBeVisible();
    await p1Page.getByRole("button", { name: /kubectl get pods/i }).click();
    await expect(p1Page.getByText(/Resposta enviada/i)).toBeVisible();

    await expect(
      p2Page.getByText("Qual comando lista pods no Kubernetes?"),
    ).toBeVisible();
    await p2Page.getByRole("button", { name: /docker ps/i }).click();

    // 9. Host closes, reveals, shows leaderboard, finishes
    await hostPage.getByRole("button", { name: /Encerrar pergunta/i }).click();
    await hostPage.getByRole("button", { name: /Revelar resposta/i }).click();
    await expect(
      stagePage.getByText(/kubectl get pods/i).first(),
    ).toBeVisible();

    await hostPage.getByRole("button", { name: /Mostrar Placar/i }).click();
    await expect(stagePage.getByText(/Ana/i).first()).toBeVisible();

    await hostPage.getByRole("button", { name: /Finalizar Quiz/i }).click();

    // 10. Results & Analytics shown to Host
    await expect(hostPage.getByText(/JSON/i).first()).toBeVisible();

    await Promise.all([
      hostCtx.close(),
      stageCtx.close(),
      p1Ctx.close(),
      p2Ctx.close(),
    ]);
  });
});
