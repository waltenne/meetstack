/**
 * Sanitize a URL before assigning it to `href` or `src` attributes in DOM/JSX.
 * Only permits safe relative paths (starting with `/` but not `//`) or `http:`/`https:` URLs.
 */
export function toSafeUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}
