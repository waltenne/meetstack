import type { WordCloudSettings } from "@meetstack/contracts";

const PUNCTUATION_RE = /[.,/#!$%^&*;:{}=\-_`~()?"'[\]\\¡¿«»""''…]/g;
const URL_SCHEME_RE = /(?:https?:\/\/|ftp:\/\/|www\.)\S+/i;
const URL_DOMAIN_RE =
  /\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|edu|gov|io|ai|co|br|dev|app|me|tv|info|biz|xyz|ly|gg|uk|de|fr|es|pt)(?:\/\S*)?\b/i;

function stripAccents(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Sanitizes raw word cloud input: normalizes to Unicode NFC, removes control
 * characters and angle brackets (<, >) to prevent XSS, and collapses whitespace.
 */
export function sanitizeWordInput(raw: string): string {
  return [...raw.normalize("NFC")]
    .filter((character) => {
      const code = character.charCodeAt(0);
      const isDisallowedControl =
        code <= 8 ||
        code === 11 ||
        code === 12 ||
        (code >= 14 && code <= 31) ||
        code === 127;
      return !isDisallowedControl && character !== "<" && character !== ">";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Counts words in a submission after trimming and splitting on whitespace.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Detects whether a submission contains a URL or domain link.
 */
export function containsUrl(text: string): boolean {
  return URL_SCHEME_RE.test(text) || URL_DOMAIN_RE.test(text);
}

function buildCanonicalKey(
  value: string,
  ignoreAccents: boolean,
  ignorePunctuation: boolean,
): string {
  let out = sanitizeWordInput(value);
  if (ignoreAccents) {
    out = stripAccents(out);
  }
  if (ignorePunctuation) {
    out = out.replace(PUNCTUATION_RE, "").replace(/\s+/g, " ").trim();
  }
  return out.toLowerCase();
}

/**
 * Normalizes a word or multi-word expression into an aggregation key
 * (`normalizedText`) and a presentation label (`displayText`), applying
 * configured aliases (case- and accent-insensitive on `sourceTerm`).
 */
export function normalizeWordTerm(
  raw: string,
  settings: Pick<
    WordCloudSettings,
    "ignoreAccents" | "ignorePunctuation" | "aliases"
  >,
): { normalizedText: string; displayText: string } {
  const cleaned = sanitizeWordInput(raw);
  if (!cleaned) {
    return { normalizedText: "", displayText: "" };
  }

  const inputAliasKey = buildCanonicalKey(
    cleaned,
    true,
    settings.ignorePunctuation,
  );

  for (const alias of settings.aliases ?? []) {
    const sourceAliasKey = buildCanonicalKey(
      alias.sourceTerm,
      true,
      settings.ignorePunctuation,
    );
    if (sourceAliasKey && inputAliasKey === sourceAliasKey) {
      const targetDisplay = sanitizeWordInput(alias.targetTerm);
      return {
        normalizedText: buildCanonicalKey(
          targetDisplay,
          settings.ignoreAccents,
          settings.ignorePunctuation,
        ),
        displayText: targetDisplay,
      };
    }
  }

  return {
    normalizedText: buildCanonicalKey(
      cleaned,
      settings.ignoreAccents,
      settings.ignorePunctuation,
    ),
    displayText: cleaned,
  };
}

/**
 * Checks whether a normalized term matches any configured blocked term
 * (exact match or whole-token match inside a multi-word expression).
 */
export function isBlockedTerm(
  normalizedText: string,
  blockedTerms: string[],
): boolean {
  const target = stripAccents(sanitizeWordInput(normalizedText)).toLowerCase();
  if (!target) return false;

  for (const rawBlocked of blockedTerms) {
    const blocked = stripAccents(sanitizeWordInput(rawBlocked)).toLowerCase();
    if (!blocked) continue;
    if (target === blocked) return true;
    const tokenRe = new RegExp(`(^|\\s)${escapeRegExp(blocked)}(\\s|$)`, "i");
    if (tokenRe.test(target)) return true;
  }

  return false;
}

/**
 * Computes the rendered font size for a word cloud term using the configured
 * scaling curve (`sqrt`, `linear`, or `log`).
 */
export function computeWordCloudFontSize(
  frequency: number,
  maxFreq: number,
  minFreq: number,
  scale: "sqrt" | "linear" | "log",
  minFontSize: number,
  maxFontSize: number,
): number {
  if (maxFontSize <= minFontSize) return minFontSize;
  if (maxFreq <= minFreq) {
    return Math.round((minFontSize + maxFontSize) / 2);
  }

  const clamped = Math.min(Math.max(frequency, minFreq), maxFreq);
  let ratio: number;

  if (scale === "linear") {
    ratio = (clamped - minFreq) / (maxFreq - minFreq);
  } else if (scale === "sqrt") {
    const sqrtMin = Math.sqrt(Math.max(0, minFreq));
    const sqrtMax = Math.sqrt(Math.max(0, maxFreq));
    const denom = sqrtMax - sqrtMin;
    ratio = denom > 0 ? (Math.sqrt(Math.max(0, clamped)) - sqrtMin) / denom : 0;
  } else {
    const logMin = Math.log1p(Math.max(0, minFreq));
    const logMax = Math.log1p(Math.max(0, maxFreq));
    const denom = logMax - logMin;
    ratio = denom > 0 ? (Math.log1p(Math.max(0, clamped)) - logMin) / denom : 0;
  }

  return Math.round(minFontSize + ratio * (maxFontSize - minFontSize));
}
