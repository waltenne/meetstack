import { describe, expect, it } from "vitest";
import { sanitizeDocUrl } from "../DocMarkdownRenderer.js";
import { normalizeSearchText } from "../DocsSearchDialog.js";
import {
  getDocContent,
  getLatestReleaseDoc,
  getReleaseDocs,
  resolveDocSlug,
} from "../../../docs/registry.js";
import {
  createHeadingSlugger,
  parseDocsLocation,
  sanitizeReturnPath,
} from "../../../lib/docs-navigation.js";
import catalog from "../../../docs/generated/docs-catalog.json" with { type: "json" };
import { filterArticleHeadings } from "../DocsToc.js";

describe("documentation safety and search", () => {
  it("allows safe links and blocks executable protocols", () => {
    expect(sanitizeDocUrl("https://example.com")).toBe("https://example.com");
    expect(sanitizeDocUrl("?doc=live-quiz#setup")).toBe("?doc=live-quiz#setup");
    expect(sanitizeDocUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeDocUrl("data:text/html,<script>bad</script>")).toBeNull();
  });

  it("normalizes accents and case for local search", () => {
    expect(normalizeSearchText("Apresentação AO VIVO")).toBe(
      "apresentacao ao vivo",
    );
    expect(normalizeSearchText("")).toBe("");
  });

  it("keeps legacy documentation redirects", () => {
    expect(resolveDocSlug("live-interactions")).toBe("live-quiz");
    expect(resolveDocSlug("infrastructure-dr")).toBe(
      "persistence-backup-recovery",
    );
  });

  it("loads bilingual content and falls back cleanly for unknown docs", async () => {
    const enResult = await getDocContent("persistence-backup-recovery", "en");
    expect(enResult.actualLang).toBe("en");
    expect(enResult.isFallback).toBe(false);
    expect(enResult.content.length).toBeGreaterThan(50);

    const missingResult = await getDocContent("non-existent-doc-slug", "en");
    expect(missingResult.isFallback).toBe(true);
  });

  it("sanitizes workspace return paths", () => {
    expect(sanitizeReturnPath("/tools/live-quiz?token=bad&view=stage")).toBe(
      "/tools/live-quiz?view=stage",
    );
    expect(sanitizeReturnPath("//evil.example")).toBe("/");
    expect(sanitizeReturnPath("/docs/live-engagement/live-quiz")).toBe("/");
  });

  it("parses canonical docs locations and legacy query links", () => {
    const docs = catalog as any[];
    const parsed = parseDocsLocation(
      "/docs",
      "?doc=live-interactions",
      "#setup",
      docs as any,
    );
    expect(parsed.slug).toBe("live-quiz");
    expect(parsed.needsRedirect).toBe(true);
  });

  it("deduplicates heading slugs", () => {
    const next = createHeadingSlugger();
    expect(next("Setup")).toBe("setup");
    expect(next("Setup")).toBe("setup-2");
    expect(next("Setup")).toBe("setup-3");
  });

  it("filters TOC headings to the active article's h2/h3 headings", () => {
    expect(
      filterArticleHeadings([
        { id: "title", text: "Title", level: 1 },
        { id: "setup", text: "Setup", level: 2 },
        { id: "comment", text: "// comment", level: 4 },
        { id: "details", text: "Details", level: 3 },
      ]),
    ).toEqual([
      { id: "setup", text: "Setup", level: 2 },
      { id: "details", text: "Details", level: 3 },
    ]);
  });

  it("does not index code comments as CRM headings", () => {
    const crm = (catalog as any[]).find(
      (entry) => entry.slug === "crm-guide" && entry.locale === "en",
    );
    const headings = crm?.headings || [];
    expect(
      headings.every(
        (heading: any) => heading.level >= 2 && heading.level <= 3,
      ),
    ).toBe(true);
    expect(
      headings.some((heading: any) =>
        /Modo local|Via painel organizador/.test(heading.text),
      ),
    ).toBe(false);
  });

  it("loads versioned release notes dynamically with SemVer ordering and metadata", async () => {
    for (const locale of ["pt-BR", "en"]) {
      const releases = getReleaseDocs(locale);
      const versions = releases.map((doc) => doc.release?.version ?? "");
      expect(versions).toEqual(expect.arrayContaining(["0.2.0", "0.1.0"]));
      expect(versions).toEqual(
        [...versions].sort((a, b) =>
          b.localeCompare(a, undefined, { numeric: true }),
        ),
      );
      expect(releases.map((doc) => doc.slug)).toEqual(
        versions.map((version) => `release-notes-v${version}`),
      );
      expect(getLatestReleaseDoc(locale)?.slug).toBe(releases[0]?.slug);
      const v020 = releases.find((doc) => doc.release?.version === "0.2.0");
      expect(v020?.release?.status).toBe("published");
      expect(v020?.release?.knownLimitations.length).toBeGreaterThan(0);
      expect(v020?.release?.githubReleaseUrl).toContain(
        "github.com/waltenne/meetstack/releases/tag/v0.2.0",
      );
      const loaded = await getDocContent("release-notes-v0.2.0", locale);
      expect(loaded.actualLang).toBe(locale);
      expect(loaded.isFallback).toBe(false);
      expect(loaded.content).toContain("v0.2.0");
    }
  });
});
