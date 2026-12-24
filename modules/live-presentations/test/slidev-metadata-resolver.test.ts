import { describe, expect, it } from "vitest";
import {
  normalizeSlidevFilename,
  resolveSlidevMetadata,
  sanitizeSlidevTitle,
} from "../src/infrastructure/slidev-metadata-resolver.js";

describe("resolveSlidevMetadata", () => {
  it("prioritizes manifest title and strips Slidev template suffix", () => {
    const result = resolveSlidevMetadata({
      manifestTitle: "Manual do Churrasqueiro DevOps - Slidev",
      indexHtml: "<title>Fallback HTML</title>",
      filename: "slide2.zip",
    });
    expect(result).toEqual({
      title: "Manual do Churrasqueiro DevOps",
      titleSource: "manifest",
    });
  });

  it("extracts frontmatter title and respects custom titleTemplate", () => {
    const result = resolveSlidevMetadata({
      slidesMarkdown:
        '---\ntitle: "Manual do Churrasqueiro DevOps"\ntitleTemplate: "%s - Slidev"\n---\n# Ignored',
      filename: "slide2.zip",
    });
    expect(result).toEqual({
      title: "Manual do Churrasqueiro DevOps",
      titleSource: "frontmatter",
    });
  });

  it("extracts og:title and <title> from index.html while preserving legitimate Slidev titles", () => {
    expect(
      resolveSlidevMetadata({
        indexHtml:
          '<html><head><meta property="og:title" content="Slidev em Produção - Slidev"><title>Other</title></head></html>',
        filename: "slide2.zip",
      }),
    ).toEqual({
      title: "Slidev em Produção",
      titleSource: "html-meta",
    });

    expect(
      resolveSlidevMetadata({
        indexHtml:
          "<html><head><title>Arquitetura &amp; DevOps - Slidev</title></head></html>",
        filename: "slide2.zip",
      }),
    ).toEqual({
      title: "Arquitetura & DevOps",
      titleSource: "html-title",
    });
  });

  it("falls back to first markdown heading, normalized filename, and generic fallback", () => {
    expect(
      resolveSlidevMetadata({
        slidesMarkdown: "# Introdução ao Kubernetes\n\nConteúdo",
        filename: "slide2.zip",
      }),
    ).toEqual({
      title: "Introdução ao Kubernetes",
      titleSource: "heading",
    });

    expect(
      resolveSlidevMetadata({ filename: "manual-do-churrasqueiro-devops.zip" }),
    ).toEqual({
      title: "Manual do churrasqueiro devops",
      titleSource: "filename",
    });

    expect(resolveSlidevMetadata({ filename: "dist.zip" })).toEqual({
      title: "Slidev Presentation",
      titleSource: "fallback",
    });
  });

  it("sanitizes XSS/HTML injection, control characters, and enforces 200-char limit", () => {
    const xss = sanitizeSlidevTitle(
      "<script>alert(1)</script><b>Manual\x00DevOps</b>",
    );
    expect(xss).toBe("alert(1)Manual DevOps");
    expect(xss).not.toContain("<script>");

    const longTitle = "A".repeat(300);
    expect(sanitizeSlidevTitle(longTitle)).toHaveLength(200);
    expect(normalizeSlidevFilename("introducao_kubernetes.zip")).toBe(
      "Introducao kubernetes",
    );
  });

  it("decodes HTML entities in a single pass without double-unescaping", () => {
    // Nested entity must NOT become an active HTML tag or double-decode
    expect(
      sanitizeSlidevTitle(
        "&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;",
      ),
    ).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(
      sanitizeSlidevTitle(
        "A &amp; B &quot;Quoted&quot; &#39;Single&#39; &#x21;",
      ),
    ).toBe(`A & B "Quoted" 'Single' !`);
  });

  it("prevents incomplete multi-character sanitization on nested/malformed tags", () => {
    const nested = sanitizeSlidevTitle(
      "<<script>script>alert(1)<</script>/script>Safe",
    );
    expect(nested).not.toContain("<");
    expect(nested).not.toContain(">");
    expect(nested).toContain("Safe");

    const upper = sanitizeSlidevTitle("<SCRIPT>evil()</SCRIPT>Clean Title");
    expect(upper).not.toContain("<");
    expect(upper).not.toContain(">");
    expect(upper).toContain("Clean Title");

    const unclosed = sanitizeSlidevTitle("Title <img src=x onerror=alert(1)");
    expect(unclosed).toBe("Title");
  });

  it("handles malformed HTML and preserves Unicode and legitimate titles", () => {
    expect(
      resolveSlidevMetadata({
        indexHtml:
          '<html><head><meta content="DevOps 🚀 &amp; Café — São Paulo" property="og:title">',
      }),
    ).toEqual({
      title: "DevOps 🚀 & Café — São Paulo",
      titleSource: "html-meta",
    });

    expect(
      resolveSlidevMetadata({
        indexHtml: "<html><head><title>Unclosed Title",
        filename: "arquitetura-moderna.zip",
      }),
    ).toEqual({
      title: "Arquitetura moderna",
      titleSource: "filename",
    });
  });

  it("processes adversarial ReDoS-style inputs in linear time", () => {
    const t0 = performance.now();
    const res1 = resolveSlidevMetadata({
      indexHtml:
        "<meta".repeat(20_000) +
        '<meta name="title" content="Safe">' +
        "<title".repeat(20_000),
      slidesMarkdown: "# " + " ".repeat(50_000) + "Heading",
      manifestTitle: "Title" + " ".repeat(50_000) + " - Slidev",
    });
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(200);
    expect(res1.title).toBe("Title");
  });
});
