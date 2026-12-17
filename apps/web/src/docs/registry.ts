/// <reference types="vite/client" />
import catalog from "./generated/docs-catalog.json" with { type: "json" };
export { APP_VERSION } from "../lib/app-version.js";
export type DocCategory =
  | "getting-started"
  | "live-engagement"
  | "administration"
  | "event-management"
  | "infrastructure"
  | "developers"
  | "whats-new";
export type Locale = "pt-BR" | "en";
export interface ReleaseMetadata {
  version: string;
  previousVersion: string | null;
  releaseType: "stable" | "prerelease";
  isPrerelease: boolean;
  status: "published" | "candidate" | "prepared" | string;
  date: string | null;
  generatedAt: string | null;
  sourceRevision: string | null;
  compareUrl: string | null;
  githubReleaseUrl: string | null;
  availableLanguages: string[];
  knownLimitations: string[];
  translationPending: number;
}
export interface DocEntry {
  id: string;
  slug: string;
  category: DocCategory;
  locale: Locale;
  repoPath: string;
  title: string;
  description?: string;
  order: number;
  headings: { id: string; text: string; level: number }[];
  maturity: string;
  lastUpdated?: string;
  sourcePath?: string;
  release?: ReleaseMetadata;
}
const rawDocs = import.meta.glob("../../../../docs/published/**/*.md", {
  query: "?raw",
  import: "default",
  eager: false,
}) as Record<string, () => Promise<{ default: string } | string>>;
const redirects: Record<string, string> = {
  "live-interactions": "live-quiz",
  "infrastructure-dr": "persistence-backup-recovery",
};
export const DOC_CATEGORIES = [
  "getting-started",
  "live-engagement",
  "administration",
  "event-management",
  "infrastructure",
  "developers",
  "whats-new",
].map((id) => ({ id: id as DocCategory, label: { "pt-BR": id, en: id } }));
const entries = catalog as Array<Record<string, any>>;
export const PUBLISHED_DOCS: DocEntry[] = entries
  .filter((x) => x.visibility !== "private")
  .map((x) => ({
    id: x.id,
    slug: x.slug || x.id,
    category: x.category || "live-engagement",
    locale: x.locale || "en",
    repoPath: x.sourcePath || "",
    title: x.title || x.id,
    description: x.description,
    order: Number(x.order || 99),
    headings: x.headings || [],
    maturity: x.maturity || "available",
    lastUpdated: x.lastUpdated,
    sourcePath: x.sourcePath,
    release: x.release,
  }));
export function resolveDocSlug(slug: string) {
  return redirects[slug] || slug;
}
function compareReleaseVersions(a: string, b: string): number {
  const parse = (value: string) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(value);
    if (!match) return null;
    return {
      numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
      prerelease: match[4] ? match[4].split(".") : [],
    };
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return a.localeCompare(b, "en");
  for (let index = 0; index < 3; index += 1) {
    if (left.numbers[index] !== right.numbers[index]) {
      return left.numbers[index]! > right.numbers[index]! ? 1 : -1;
    }
  }
  if (!left.prerelease.length && !right.prerelease.length) return 0;
  if (!left.prerelease.length) return 1;
  if (!right.prerelease.length) return -1;
  const max = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < max; index += 1) {
    const l = left.prerelease[index];
    const r = right.prerelease[index];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    const ln = /^\d+$/.test(l);
    const rn = /^\d+$/.test(r);
    if (ln && rn) return Number(l) > Number(r) ? 1 : -1;
    if (ln) return -1;
    if (rn) return 1;
    return l > r ? 1 : -1;
  }
  return 0;
}
export function getReleaseDocs(locale: string): DocEntry[] {
  const lang: Locale = locale.startsWith("en") ? "en" : "pt-BR";
  return PUBLISHED_DOCS.filter(
    (doc) => doc.locale === lang && doc.category === "whats-new" && doc.release,
  ).sort((a, b) => {
    const versionCompare = compareReleaseVersions(
      b.release?.version || "",
      a.release?.version || "",
    );
    if (versionCompare !== 0) return versionCompare;
    return (a.order || 99) - (b.order || 99);
  });
}
export function getLatestReleaseDoc(locale: string): DocEntry | null {
  return getReleaseDocs(locale)[0] || null;
}
export function getDocsForLocale(locale: string) {
  const lang: Locale = locale.startsWith("en") ? "en" : "pt-BR";
  return PUBLISHED_DOCS.filter((d) => d.locale === lang || !d.locale).sort(
    (a, b) => (a.order || 99) - (b.order || 99),
  );
}
export async function getDocContent(
  docId: string,
  lang: string,
): Promise<{ content: string; actualLang: Locale; isFallback: boolean }> {
  const normalized: Locale = lang.startsWith("en") ? "en" : "pt-BR";
  const slug = resolveDocSlug(docId);
  for (const actualLang of [
    normalized,
    normalized === "en" ? "pt-BR" : "en",
  ] as Locale[]) {
    const key = `../../../../docs/published/${actualLang}/${slug}.md`;
    const loader = rawDocs[key];
    if (loader) {
      const value = await loader();
      return {
        content: typeof value === "string" ? value : value.default,
        actualLang,
        isFallback: actualLang !== normalized,
      };
    }
  }
  return {
    content: "# Document not found",
    actualLang: normalized,
    isFallback: true,
  };
}
