import { describe, it, expect } from "vitest";
import { sanitizeDocUrl } from "./components/docs/DocMarkdownRenderer.js";
import { classifyError } from "./components/ErrorBoundary.js";
import {
  ROUTE_REGISTRY,
  getRoutesByDomain,
  findRouteById,
  resolveRouteEntry,
} from "./navigation/route-registry.js";

describe("Wave 1 — Documentation Link Security (TD-12 / FE-13)", () => {
  it("blocks protocol-relative and dangerous URLs", () => {
    expect(sanitizeDocUrl("//evil.example/payload")).toBeNull();
    expect(sanitizeDocUrl("  //evil.example/x")).toBeNull();
    expect(sanitizeDocUrl("/\\evil.example/payload")).toBeNull();
    expect(sanitizeDocUrl("java\tscript:alert(1)")).toBeNull();
    expect(sanitizeDocUrl("javascript:alert(1)")).toBeNull();
    expect(
      sanitizeDocUrl("data:text/html,<script>alert(1)</script>"),
    ).toBeNull();
    expect(sanitizeDocUrl("vbscript:msgbox(1)")).toBeNull();
    expect(sanitizeDocUrl("")).toBeNull();
  });

  it("allows safe documentation URLs", () => {
    expect(sanitizeDocUrl("https://meetstack.dev/docs")).toBe(
      "https://meetstack.dev/docs",
    );
    expect(sanitizeDocUrl("http://localhost:5173/docs")).toBe(
      "http://localhost:5173/docs",
    );
    expect(sanitizeDocUrl("mailto:support@meetstack.dev")).toBe(
      "mailto:support@meetstack.dev",
    );
    expect(sanitizeDocUrl("?doc=getting-started")).toBe("?doc=getting-started");
    expect(sanitizeDocUrl("#section-1")).toBe("#section-1");
    expect(sanitizeDocUrl("/docs/guide")).toBe("/docs/guide");
    expect(sanitizeDocUrl("./relative.md")).toBe("./relative.md");
  });
});

describe("Wave 1 — Error Boundary Classification (TD-05 / FE-03)", () => {
  it("classifies chunk, async, and render errors", () => {
    expect(
      classifyError(new Error("Failed to fetch dynamically imported module")),
    ).toBe("chunk");
    const chunkErr = new Error("Loading chunk 42 failed.");
    chunkErr.name = "ChunkLoadError";
    expect(classifyError(chunkErr)).toBe("chunk");
    expect(classifyError(new Error("Network timeout while loading"))).toBe(
      "async",
    );
    expect(
      classifyError(new Error("Cannot read properties of undefined")),
    ).toBe("render");
  });
});

describe("Wave 1 — Navigation & Route Registry (FE-08)", () => {
  it("has unique IDs and paths across all registered routes", () => {
    const ids = ROUTE_REGISTRY.map((r) => r.id);
    const paths = ROUTE_REGISTRY.map((r) => r.path);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("separates public live routes from authenticated studio routes", () => {
    expect(findRouteById("stage-presentations")?.authRequired).toBe(false);
    expect(findRouteById("remote-presentations")?.authRequired).toBe(false);
    expect(findRouteById("audience-presentations")?.authRequired).toBe(false);
    expect(findRouteById("live-presentations")?.authRequired).toBe(true);
    expect(getRoutesByDomain("live-engagement").length).toBeGreaterThanOrEqual(
      5,
    );
  });

  it("resolves active shell route aliases to canonical registry entries", () => {
    expect(resolveRouteEntry("catalog")?.id).toBe("home");
    expect(resolveRouteEntry("home")?.domain).toBe("platform-core");
    expect(resolveRouteEntry("raffle")?.id).toBe("live-raffle");
    expect(resolveRouteEntry("sorteio")?.id).toBe("live-raffle");
    expect(resolveRouteEntry("live-raffle")?.domain).toBe("live-engagement");
    expect(resolveRouteEntry("live-presentations")?.domain).toBe(
      "live-engagement",
    );
    expect(resolveRouteEntry("live-quiz")?.domain).toBe("live-engagement");
    expect(resolveRouteEntry("word-cloud")?.id).toBe("live-word-cloud");
    expect(resolveRouteEntry("mascot-racer")?.id).toBe("mascot-racer");
    expect(resolveRouteEntry("crm")?.domain).toBe("event-business");
    expect(resolveRouteEntry("settings")?.domain).toBe("platform-core");
    expect(resolveRouteEntry("docs")?.layout).toBe("docs");
  });
});
