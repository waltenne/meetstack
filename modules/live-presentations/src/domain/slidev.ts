import type { SlidevOfflineStatus } from "@meetstack/contracts";

export interface SlidevProjectDetection {
  kind: "meetstack_bundle" | "compiled_bundle" | "source_project" | "unknown";
  entryPoints: string[];
  packageManager: "pnpm" | "npm" | "yarn" | "unknown";
  hasBridge: boolean;
  hasCustomComponents: boolean;
  hasCustomLayouts: boolean;
  hasGlobalTop: boolean;
  hasGlobalBottom: boolean;
  hasPublicAssets: boolean;
}

const IGNORED_PREFIXES = [".git/", "node_modules/", ".env", ".DS_Store"];

export function isIgnoredSlidevPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return IGNORED_PREFIXES.some(
    (prefix) =>
      normalized === prefix.replace(/\/$/, "") || normalized.startsWith(prefix),
  );
}

export function detectSlidevProjectStructure(
  rawPaths: readonly string[],
): SlidevProjectDetection {
  const paths = rawPaths
    .map((p) => p.replace(/\\/g, "/").replace(/^\/+/, ""))
    .filter((p) => p.length > 0 && !isIgnoredSlidevPath(p));

  const pathSet = new Set(paths);
  const hasManifest = pathSet.has("manifest.json");
  const hasDistIndex = pathSet.has("dist/index.html");
  const hasRootIndex = pathSet.has("index.html");
  const hasAssets = paths.some(
    (p) => p.startsWith("assets/") || p.startsWith("dist/assets/"),
  );

  const entryPoints = paths.filter(
    (p) => p === "slides.md" || p.endsWith("/slides.md"),
  );

  const packageManager: SlidevProjectDetection["packageManager"] = pathSet.has(
    "pnpm-lock.yaml",
  )
    ? "pnpm"
    : pathSet.has("package-lock.json")
      ? "npm"
      : pathSet.has("yarn.lock")
        ? "yarn"
        : "unknown";

  const hasBridge = paths.some(
    (p) =>
      p.includes("meetstack-slidev-bridge") || p.includes("meetstack-bridge"),
  );

  let kind: SlidevProjectDetection["kind"] = "unknown";
  if (hasManifest && hasDistIndex) {
    kind = "meetstack_bundle";
  } else if (hasRootIndex && hasAssets && entryPoints.length === 0) {
    kind = "compiled_bundle";
  } else if (entryPoints.length > 0 || pathSet.has("package.json")) {
    kind = "source_project";
  }

  return {
    kind,
    entryPoints,
    packageManager,
    hasBridge,
    hasCustomComponents: paths.some((p) => p.includes("components/")),
    hasCustomLayouts: paths.some((p) => p.includes("layouts/")),
    hasGlobalTop: paths.some((p) => p.endsWith("global-top.vue")),
    hasGlobalBottom: paths.some((p) => p.endsWith("global-bottom.vue")),
    hasPublicAssets: paths.some((p) => p.includes("public/")),
  };
}

export function analyzeSlidevOfflineCompatibility(
  externalUrls: readonly string[],
): {
  status: SlidevOfflineStatus;
  externalResources: string[];
  warnings: string[];
} {
  const uniqueUrls = Array.from(
    new Set(externalUrls.map((u) => u.trim()).filter(Boolean)),
  );

  if (uniqueUrls.length === 0) {
    return {
      status: "fully_local",
      externalResources: [],
      warnings: [],
    };
  }

  const optionalDomains = ["fonts.googleapis.com", "fonts.gstatic.com"];
  const hasRequiredExternal = uniqueUrls.some(
    (url) => !optionalDomains.some((domain) => url.includes(domain)),
  );

  if (hasRequiredExternal) {
    return {
      status: "requires_internet",
      externalResources: uniqueUrls,
      warnings: [
        "External resources detected that may require internet access during presentation.",
      ],
    };
  }

  return {
    status: "local_with_optional_external",
    externalResources: uniqueUrls,
    warnings: [
      "External font stylesheets detected; presentation works offline with system fallback fonts.",
    ],
  };
}
