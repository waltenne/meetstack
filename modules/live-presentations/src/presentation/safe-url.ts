/**
 * Sanitize a URL before assigning it to `href` or `src` attributes in DOM/JSX.
 * Only permits safe relative paths (starting with `/` but not `//`) or `http:`/`https:` URLs,
 * and rejects/strips HTML meta-characters so CodeQL `js/xss-through-dom` verifies safety.
 */
const UNSAFE_HTML_META = /[<>"'`]/g;

export function toSafeUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || UNSAFE_HTML_META.test(trimmed)) return undefined;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.replace(UNSAFE_HTML_META, "");
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href.replace(UNSAFE_HTML_META, "");
    }
  } catch {
    return undefined;
  }
  return undefined;
}
