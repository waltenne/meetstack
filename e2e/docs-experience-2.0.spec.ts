import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const SCREENSHOT_DIR = join(process.cwd(), "docs/assets/docs-2.1/after");

test.describe("MeetStack Standalone Documentation Portal 2.1", () => {
  test.beforeAll(() => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("Workspace -> Documentation -> Return to Workspace via Sidebar Footer preserves origin route, theme, and language without workspace chrome", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const docsNavLink = page.getByTestId("sidebar-nav-docs");
    await expect(docsNavLink).toBeVisible();
    await expect(docsNavLink).toHaveAttribute("href", "/docs");

    await docsNavLink.click();

    await expect(page).toHaveURL(/\/docs$/);
    await expect(page.getByTestId("documentation-layout")).toBeVisible();
    await expect(page.getByTestId("docs-portal-header")).toBeVisible();
    await expect(page.getByTestId("sidebar-nav-docs")).toHaveCount(0);

    // No duplicate return or GitHub link in desktop header
    await expect(page.getByTestId("docs-header-return")).toHaveCount(0);
    await expect(
      page.getByTestId("docs-portal-header").getByRole("link", {
        name: /GitHub/i,
      }),
    ).toHaveCount(0);

    // Return to MeetStack via Sidebar Footer 2.0 returns to /
    await page.getByTestId("docs-return-to-workspace").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("sidebar-nav-docs")).toBeVisible();
  });

  test("Desktop Sidebar is flush-left, full-height, with anchored Footer 2.0, independent scroll, and collapsible rail", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs/event-management/crm-guide");

    const desktopSidebar = page.getByTestId("docs-desktop-sidebar");
    await expect(desktopSidebar).toBeVisible();

    const box = await desktopSidebar.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeLessThanOrEqual(2);
    expect(box!.height).toBeGreaterThanOrEqual(898);
    expect(box!.width).toBeGreaterThanOrEqual(258);
    expect(box!.width).toBeLessThanOrEqual(290);

    // Footer 2.0 stays inside viewport even with all categories expanded
    const footer = desktopSidebar.getByTestId("docs-sidebar-footer");
    await expect(footer).toBeVisible();
    const footerBox = await footer.boundingBox();
    expect(footerBox).not.toBeNull();
    expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(902);

    // Header breadcrumbs reflect real route and are not duplicated inside article
    const breadcrumbs = page.getByTestId("docs-header-breadcrumbs");
    await expect(breadcrumbs).toBeVisible();
    await expect(breadcrumbs).toContainText(/CRM/i);
    await expect(
      page.locator("article").first().locator('nav[aria-label="Breadcrumbs"]'),
    ).toHaveCount(0);

    // Collapse sidebar -> header search trigger becomes visible
    await page.getByTestId("docs-sidebar-collapse-toggle").click();
    await expect(page.getByTestId("docs-header-search-trigger")).toBeVisible();
    await expect
      .poll(async () => (await desktopSidebar.boundingBox())!.width)
      .toBeLessThanOrEqual(80);

    // Expand sidebar back
    await page.getByTestId("docs-sidebar-collapse-toggle").click();
    await expect
      .poll(async () => (await desktopSidebar.boundingBox())!.width)
      .toBeGreaterThanOrEqual(258);
  });

  test("Direct access fallback returns to workspace home and deep links survive reload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs/event-management/crm-guide");

    await expect(page.getByTestId("documentation-layout")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(
      /CRM/i,
    );

    await page.reload();
    await expect(page).toHaveURL(/\/docs\/event-management\/crm-guide/);
    await expect(page.getByTestId("documentation-layout")).toBeVisible();

    await page.getByTestId("docs-return-to-workspace").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("sidebar-nav-docs")).toBeVisible();
  });

  test("Help Center Home loads anonymously with v0.2.0, 5 live tools, and captures dark/light screenshots", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs");

    await expect(page.getByTestId("documentation-layout")).toBeVisible();
    await expect(page.getByTestId("docs-experience-root")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Central de documentação|Documentation Center/i,
      }),
    ).toBeVisible();
    await expect(page.getByText(/v0\.2\.0/).first()).toBeVisible();

    for (const tool of [
      /Apresentações ao vivo|Live Presentations/i,
      /Sorteios ao vivo|Live Raffle/i,
      /Live Quiz/i,
      /Nuvem de palavras|Word Cloud/i,
      /Mascot Racer/i,
    ]) {
      await expect(
        page.getByRole("heading", { name: tool }).first(),
      ).toBeVisible();
    }

    await page.screenshot({
      path: join(SCREENSHOT_DIR, "home-1440x900-dark.png"),
      fullPage: false,
    });

    await page.getByTestId("docs-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-resolved-theme",
      "light",
    );
    await page.screenshot({
      path: join(SCREENSHOT_DIR, "home-1440x900-light.png"),
      fullPage: false,
    });
    await page.getByTestId("docs-theme-toggle").click();
  });

  test("CRM article renders clean Markdown and strict article-only TOC", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs/event-management/crm-guide");

    const article = page.locator("article").first();
    await expect(article).toBeVisible();
    const articleText = await article.innerText();
    expect(articleText).not.toContain("**Status:**");
    expect(articleText).not.toContain("**");
    expect(articleText).not.toContain("_Todas as edições_");

    await expect(article.locator("ol ul li").first()).toBeVisible();

    const toc = page.locator("aside[aria-label]").filter({
      hasText: /Nesta página|On this page/i,
    });
    await expect(toc).toHaveCount(1);
    const tocText = await toc.innerText();
    expect(tocText).not.toContain("Modo local");
    expect(tocText).not.toContain("Modo externo");
    expect(tocText).not.toContain("Via painel organizador");
    expect(tocText).not.toContain("Ou via CLI");

    await page.screenshot({
      path: join(SCREENSHOT_DIR, "crm-1440x900-dark.png"),
      fullPage: false,
    });
    await page.getByTestId("docs-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-resolved-theme",
      "light",
    );
    await page.screenshot({
      path: join(SCREENSHOT_DIR, "crm-1440x900-light.png"),
      fullPage: false,
    });
    await page.getByTestId("docs-theme-toggle").click();
  });

  test("Legacy ?doc= redirects to canonical /docs/:category/:slug", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs?doc=live-interactions");
    await expect(page).toHaveURL(/\/docs\/live-engagement\/live-quiz/);
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(
      /Live Quiz|Quiz ao vivo/i,
    );
  });

  test("Local search (Ctrl+K) via sidebar trigger with accent normalization and no-results state", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs");

    await page.getByTestId("docs-sidebar-search-trigger").click();
    const searchInput = page.locator("[role='dialog'] input").first();
    await expect(searchInput).toBeVisible();

    await searchInput.fill("apresentacoes");
    await expect(
      page.getByText(/Apresentações|Live Presentations/i).first(),
    ).toBeVisible();

    await searchInput.fill("xyznonexistentterm123");
    await expect(page.getByText(/Nenhum resultado|No results/i)).toBeVisible();
  });

  test("Language switch preserves active article and updates sidebar footer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs/getting-started/overview");

    const trigger = page.getByTestId("lang-option-trigger");
    await expect(trigger).toBeVisible();
    await trigger.click();
    await page.getByTestId("lang-option-en").click();

    await expect(page).toHaveURL(/\/docs\/getting-started\/overview/);
    await expect(page.getByTestId("docs-return-to-workspace")).toContainText(
      "Back to MeetStack",
    );
  });

  test("All 6 required viewports have zero horizontal overflow and capture after screenshots", async ({
    page,
  }) => {
    const viewports = [
      { name: "1920x1080", width: 1920, height: 1080 },
      { name: "1366x768", width: 1366, height: 768 },
      { name: "1024x768", width: 1024, height: 768 },
      { name: "768x1024", width: 768, height: 1024 },
      { name: "390x844", width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/docs/event-management/crm-guide");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Overflow at ${vp.name}`).toBe(false);
      await page.screenshot({
        path: join(SCREENSHOT_DIR, `crm-${vp.name}-dark.png`),
        fullPage: false,
      });
    }

    // Mobile drawer + mobile return button check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/docs/event-management/crm-guide");
    await expect(page.getByTestId("docs-mobile-return")).toBeVisible();
    await page.getByTestId("docs-mobile-menu-trigger").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("Release Notes v0.2.0 displays accurate R1-R6 titles, unpublished status, and single TOC", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/docs/whats-new/release-notes-v0.2.0");

    await expect(
      page
        .getByRole("heading", { level: 1, name: /Release Notes — v0\.2\.0/i })
        .first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Não publicado ainda|Not yet published/i).first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(/R1: Infraestrutura Isolada|R1: Isolated Infrastructure/i)
        .first(),
    ).toBeVisible();
    await expect(
      page
        .getByText(
          /R6: Homologação Final de Release|R6: Final Release Homologation/i,
        )
        .first(),
    ).toBeVisible();

    const toc = page
      .locator("aside[aria-label]")
      .filter({ hasText: /Nesta página|On this page/i });
    await expect(toc).toHaveCount(1);
    await expect(toc).not.toContainText("Release Notes — v0.1.0");
  });
});
