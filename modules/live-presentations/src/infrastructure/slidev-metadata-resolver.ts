export type SlidevTitleSource =
  | "manifest"
  | "frontmatter"
  | "html-meta"
  | "html-title"
  | "heading"
  | "filename"
  | "fallback";

export interface SlidevDetectedMetadata {
  title: string;
  titleSource: SlidevTitleSource;
}

export interface ResolveSlidevMetadataInput {
  manifestTitle?: string | null;
  slidesMarkdown?: string | null;
  indexHtml?: string | null;
  filename?: string | null;
}

const GENERIC_PLACEHOLDERS = new Set([
  "",
  "slidev",
  "welcome to slidev",
  "untitled",
  "presentation",
  "slidev presentation",
  "dist",
  "assets",
  "index",
  "public",
  "static",
]);

const MAX_TITLE_LENGTH = 200;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : "";
    });
}

export function sanitizeSlidevTitle(raw: string): string {
  const withoutTags = decodeHtmlEntities(raw).replace(/<[^>]*>/g, "");
  let cleaned = "";
  for (let i = 0; i < withoutTags.length; i += 1) {
    const code = withoutTags.charCodeAt(i);
    cleaned += code < 32 || code === 127 ? " " : withoutTags[i];
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_LENGTH);
}

function isUsableTitle(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && !GENERIC_PLACEHOLDERS.has(normalized);
}

function stripSlidevTemplateSuffix(
  title: string,
  titleTemplate?: string | null,
): string {
  if (titleTemplate && titleTemplate.includes("%s")) {
    const [prefix, suffix] = titleTemplate.split("%s", 2);
    let result = title;
    if (prefix && result.startsWith(prefix))
      result = result.slice(prefix.length);
    if (suffix && result.endsWith(suffix))
      result = result.slice(0, result.length - suffix.length);
    return result.trim();
  }
  return title.replace(/\s*[-–—|]\s*Slidev\s*$/i, "").trim();
}

function extractFrontmatter(markdown: string): {
  title?: string;
  titleTemplate?: string;
} {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const block = match[1] ?? "";
  const readKey = (key: string): string | undefined => {
    const m = block.match(new RegExp(`^${key}\\s*:\\s*(.+)$`, "m"));
    if (!m?.[1]) return undefined;
    return m[1].trim().replace(/^['"]|['"]$/g, "");
  };
  return {
    title: readKey("title"),
    titleTemplate: readKey("titleTemplate"),
  };
}

function extractFirstHeading(markdown: string): string | undefined {
  const withoutFrontmatter = markdown.replace(
    /^---\r?\n[\s\S]*?\r?\n---\r?\n?/,
    "",
  );
  const match = withoutFrontmatter.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

function extractHtmlMetaTitle(html: string): string | undefined {
  const ogMatch =
    html.match(
      /<meta[^>]+(?:property|name)=["'](?:og:title|twitter:title|title)["'][^>]+content=["']([^"']+)["']/i,
    ) ??
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:title|twitter:title|title)["']/i,
    );
  return ogMatch?.[1];
}

function extractHtmlTitleTag(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1];
}

export function normalizeSlidevFilename(filename: string): string {
  const base = filename
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.meetstack\.zip$/i, "")
    .replace(/\.zip$/i, "")
    .trim();
  if (!base || GENERIC_PLACEHOLDERS.has(base.toLowerCase())) return "";
  const spaced = base
    .replace(/_/g, " ")
    .replace(/(?<=[a-z0-9])-(?=[a-z0-9])/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!spaced || GENERIC_PLACEHOLDERS.has(spaced.toLowerCase())) return "";
  const capitalized = spaced.charAt(0).toUpperCase() + spaced.slice(1);
  return sanitizeSlidevTitle(capitalized);
}

export function resolveSlidevMetadata(
  input: ResolveSlidevMetadataInput,
): SlidevDetectedMetadata {
  const fm = input.slidesMarkdown
    ? extractFrontmatter(input.slidesMarkdown)
    : {};

  if (input.manifestTitle) {
    const cleaned = sanitizeSlidevTitle(
      stripSlidevTemplateSuffix(input.manifestTitle, fm.titleTemplate),
    );
    if (isUsableTitle(cleaned)) {
      return { title: cleaned, titleSource: "manifest" };
    }
  }

  if (fm.title) {
    const cleaned = sanitizeSlidevTitle(
      stripSlidevTemplateSuffix(fm.title, fm.titleTemplate),
    );
    if (isUsableTitle(cleaned)) {
      return { title: cleaned, titleSource: "frontmatter" };
    }
  }

  if (input.indexHtml) {
    const metaTitle = extractHtmlMetaTitle(input.indexHtml);
    if (metaTitle) {
      const cleaned = sanitizeSlidevTitle(
        stripSlidevTemplateSuffix(metaTitle, fm.titleTemplate),
      );
      if (isUsableTitle(cleaned)) {
        return { title: cleaned, titleSource: "html-meta" };
      }
    }

    const htmlTitle = extractHtmlTitleTag(input.indexHtml);
    if (htmlTitle) {
      const cleaned = sanitizeSlidevTitle(
        stripSlidevTemplateSuffix(htmlTitle, fm.titleTemplate),
      );
      if (isUsableTitle(cleaned)) {
        return { title: cleaned, titleSource: "html-title" };
      }
    }
  }

  if (input.slidesMarkdown) {
    const heading = extractFirstHeading(input.slidesMarkdown);
    if (heading) {
      const cleaned = sanitizeSlidevTitle(heading);
      if (isUsableTitle(cleaned)) {
        return { title: cleaned, titleSource: "heading" };
      }
    }
  }

  if (input.filename) {
    const normalized = normalizeSlidevFilename(input.filename);
    if (isUsableTitle(normalized)) {
      return { title: normalized, titleSource: "filename" };
    }
  }

  return { title: "Slidev Presentation", titleSource: "fallback" };
}
