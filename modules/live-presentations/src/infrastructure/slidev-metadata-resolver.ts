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
const MAX_METADATA_SCAN_CHARS = 65_536;
const MAX_RAW_TITLE_CHARS = 4_096;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/**
 * Single-pass HTML entity decoder. Each entity is decoded at most once,
 * preventing double-unescaping (e.g. `&amp;lt;` -> `&lt;`, never `<`).
 */
function decodeHtmlEntitiesOnce(input: string): string {
  return input.replace(
    /&(?:(amp|lt|gt|quot|apos)|#(\d{1,7})|#x([0-9a-fA-F]{1,6}));/gi,
    (
      match,
      named: string | undefined,
      dec: string | undefined,
      hex: string | undefined,
    ) => {
      if (named) {
        return NAMED_HTML_ENTITIES[named.toLowerCase()] ?? match;
      }
      const codePoint = dec
        ? Number.parseInt(dec, 10)
        : Number.parseInt(hex ?? "", 16);
      if (
        Number.isFinite(codePoint) &&
        codePoint >= 32 &&
        codePoint <= 0x10ffff &&
        !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ) {
        return String.fromCodePoint(codePoint);
      }
      return "";
    },
  );
}

/**
 * Linear-time HTML tag stripper (no regex backtracking, no incomplete
 * multi-character sanitization). Removes any `<...>` tag spans and strips
 * residual unclosed `<` or `>` characters so no HTML tag syntax can survive.
 */
function stripHtmlMarkup(input: string): string {
  let out = "";
  let inTag = false;
  let quote: string | null = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (inTag) {
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        inTag = false;
      }
      continue;
    }
    if (ch === "<") {
      inTag = true;
      quote = null;
      continue;
    }
    if (ch === ">") {
      continue;
    }
    out += ch;
  }
  return out;
}

export function sanitizeSlidevTitle(raw: string): string {
  const bounded = raw.slice(0, MAX_RAW_TITLE_CHARS);
  // Strip raw HTML tags first, then decode HTML entities in a single pass,
  // then strip any markup characters that could have been introduced by entities.
  const withoutMarkup = stripHtmlMarkup(
    decodeHtmlEntitiesOnce(stripHtmlMarkup(bounded)),
  );
  let cleaned = "";
  for (let i = 0; i < withoutMarkup.length; i += 1) {
    const code = withoutMarkup.charCodeAt(i);
    cleaned += code < 32 || code === 127 ? " " : withoutMarkup[i];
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

  // Linear-time suffix stripping for `[-–—|] Slidev` without regex backtracking.
  const trimmed = title.trim();
  if (trimmed.length >= 6 && trimmed.slice(-6).toLowerCase() === "slidev") {
    const beforeSlidev = trimmed.slice(0, -6).trimEnd();
    const lastChar = beforeSlidev.at(-1);
    if (
      lastChar === "-" ||
      lastChar === "–" ||
      lastChar === "—" ||
      lastChar === "|"
    ) {
      return beforeSlidev.slice(0, -1).trim();
    }
  }
  return trimmed;
}

function extractFrontmatter(markdown: string): {
  title?: string;
  titleTemplate?: string;
} {
  const bounded = markdown.slice(0, MAX_METADATA_SCAN_CHARS);
  const lines = bounded.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return {};

  let endIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === "---") {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) return {};

  const result: { title?: string; titleTemplate?: string } = {};
  for (let i = 1; i < endIndex; i += 1) {
    const line = lines[i]!;
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    if (key !== "title" && key !== "titleTemplate") continue;
    let value = line.slice(colonIdx + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (value.length > 0) {
      result[key] = value;
    }
  }
  return result;
}

function extractFirstHeading(markdown: string): string | undefined {
  const bounded = markdown.slice(0, MAX_METADATA_SCAN_CHARS);
  const lines = bounded.split(/\r?\n/);
  let startIndex = 0;

  if (lines[0]?.trim() === "---") {
    for (let i = 1; i < lines.length; i += 1) {
      if (lines[i]?.trim() === "---") {
        startIndex = i + 1;
        break;
      }
    }
  }

  for (let i = startIndex; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (line.startsWith("#") && line.length > 1) {
      const next = line[1]!;
      if (next === " " || next === "\t") {
        const heading = line.slice(2).trim();
        if (heading.length > 0) return heading;
      }
    }
  }
  return undefined;
}

function parseHtmlAttributes(tagContent: string): Map<string, string> {
  const attrs = new Map<string, string>();
  let i = 0;
  const len = tagContent.length;

  while (i < len) {
    while (i < len && /\s/.test(tagContent[i]!)) i += 1;
    if (i >= len || tagContent[i] === "/") break;

    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(tagContent[i]!)) i += 1;
    const name = tagContent.slice(nameStart, i).toLowerCase();

    while (i < len && /\s/.test(tagContent[i]!)) i += 1;
    if (i >= len || tagContent[i] !== "=") {
      if (name) attrs.set(name, "");
      continue;
    }
    i += 1; // skip '='
    while (i < len && /\s/.test(tagContent[i]!)) i += 1;

    let value: string;
    const quote = tagContent[i];
    if (quote === '"' || quote === "'") {
      i += 1;
      const valStart = i;
      while (i < len && tagContent[i] !== quote) i += 1;
      value = tagContent.slice(valStart, i);
      if (i < len && tagContent[i] === quote) i += 1;
    } else {
      const valStart = i;
      while (i < len && !/[\s>]/.test(tagContent[i]!)) i += 1;
      value = tagContent.slice(valStart, i);
    }

    if (name) attrs.set(name, value);
  }
  return attrs;
}

const META_TITLE_KEYS = new Set(["og:title", "twitter:title", "title"]);

function extractHtmlMetaTitle(html: string): string | undefined {
  const bounded = html.slice(0, MAX_METADATA_SCAN_CHARS);
  const lower = bounded.toLowerCase();
  let pos = 0;

  while (pos < bounded.length) {
    const start = lower.indexOf("<meta", pos);
    if (start === -1) break;
    const afterTagName = start + 5;
    if (
      afterTagName < bounded.length &&
      !/[\s/>]/.test(bounded[afterTagName]!)
    ) {
      pos = afterTagName;
      continue;
    }
    const end = bounded.indexOf(">", afterTagName);
    if (end === -1) break;

    const attrs = parseHtmlAttributes(bounded.slice(afterTagName, end));
    const key = (
      attrs.get("property") ??
      attrs.get("name") ??
      ""
    ).toLowerCase();
    const content = attrs.get("content");
    if (META_TITLE_KEYS.has(key) && content && content.trim().length > 0) {
      return content;
    }
    pos = end + 1;
  }
  return undefined;
}

function extractHtmlTitleTag(html: string): string | undefined {
  const bounded = html.slice(0, MAX_METADATA_SCAN_CHARS);
  const lower = bounded.toLowerCase();
  let pos = 0;

  while (pos < bounded.length) {
    const openStart = lower.indexOf("<title", pos);
    if (openStart === -1) return undefined;
    const afterName = openStart + 6;
    if (afterName < bounded.length && !/[\s/>]/.test(bounded[afterName]!)) {
      pos = afterName;
      continue;
    }
    const openEnd = bounded.indexOf(">", afterName);
    if (openEnd === -1) return undefined;
    const closeStart = lower.indexOf("</title>", openEnd + 1);
    if (closeStart === -1) return undefined;
    return bounded.slice(openEnd + 1, closeStart);
  }
  return undefined;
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
