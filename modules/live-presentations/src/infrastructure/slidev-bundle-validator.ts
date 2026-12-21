import { posix } from "node:path";
import {
  SlidevManifestSchema,
  type SlidevManifest,
} from "@meetstack/contracts";

export interface SlidevBundleValidationLimits {
  maxCompressedBytes: number;
  maxUncompressedBytes: number;
  maxFiles: number;
  maxDirectoryDepth: number;
}

export const DEFAULT_SLIDEV_BUNDLE_LIMITS: SlidevBundleValidationLimits = {
  maxCompressedBytes: 150 * 1024 * 1024, // 150 MB
  maxUncompressedBytes: 400 * 1024 * 1024, // 400 MB
  maxFiles: 5000,
  maxDirectoryDepth: 16,
};

export interface SlidevArchiveEntryMeta {
  path: string;
  uncompressedSize: number;
  isSymlink?: boolean;
}

export class SlidevBundleValidationError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "PATH_TRAVERSAL"
      | "ABSOLUTE_PATH"
      | "SYMLINK_NOT_ALLOWED"
      | "LIMIT_EXCEEDED"
      | "FORBIDDEN_FILE"
      | "INVALID_MANIFEST"
      | "DUPLICATE_ENTRY",
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = "SlidevBundleValidationError";
  }
}

const FORBIDDEN_SEGMENTS = new Set([
  ".git",
  ".env",
  "node_modules",
  ".npmrc",
  ".pnpm-store",
]);

export function validateSlidevArchiveEntries(
  entries: readonly SlidevArchiveEntryMeta[],
  compressedSize: number,
  limits: SlidevBundleValidationLimits = DEFAULT_SLIDEV_BUNDLE_LIMITS,
): void {
  if (compressedSize > limits.maxCompressedBytes) {
    throw new SlidevBundleValidationError(
      `Compressed bundle exceeds maximum allowed size (${limits.maxCompressedBytes} bytes)`,
      "LIMIT_EXCEEDED",
    );
  }

  if (entries.length > limits.maxFiles) {
    throw new SlidevBundleValidationError(
      `Bundle contains too many files (${entries.length} > ${limits.maxFiles})`,
      "LIMIT_EXCEEDED",
    );
  }

  let totalUncompressed = 0;
  const seen = new Set<string>();

  for (const entry of entries) {
    if (entry.isSymlink) {
      throw new SlidevBundleValidationError(
        `Symlinks are not allowed in Slidev bundles: ${entry.path}`,
        "SYMLINK_NOT_ALLOWED",
      );
    }

    const raw = entry.path.replace(/\\/g, "/");
    if (raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) {
      throw new SlidevBundleValidationError(
        `Absolute paths are not allowed: ${entry.path}`,
        "ABSOLUTE_PATH",
      );
    }

    const normalized = posix.normalize(raw);
    if (
      normalized === ".." ||
      normalized.startsWith("../") ||
      normalized.includes("/../")
    ) {
      throw new SlidevBundleValidationError(
        `Path traversal detected: ${entry.path}`,
        "PATH_TRAVERSAL",
      );
    }

    if (seen.has(normalized)) {
      throw new SlidevBundleValidationError(
        `Duplicate archive entry: ${normalized}`,
        "DUPLICATE_ENTRY",
      );
    }
    seen.add(normalized);

    const segments = normalized.split("/").filter(Boolean);
    if (segments.length > limits.maxDirectoryDepth) {
      throw new SlidevBundleValidationError(
        `Directory depth exceeds limit (${segments.length} > ${limits.maxDirectoryDepth}): ${normalized}`,
        "LIMIT_EXCEEDED",
      );
    }

    for (const seg of segments) {
      if (FORBIDDEN_SEGMENTS.has(seg) || seg.startsWith(".env.")) {
        throw new SlidevBundleValidationError(
          `Forbidden file or directory in bundle: ${normalized}`,
          "FORBIDDEN_FILE",
        );
      }
    }

    totalUncompressed += Math.max(0, entry.uncompressedSize);
    if (totalUncompressed > limits.maxUncompressedBytes) {
      throw new SlidevBundleValidationError(
        `Uncompressed bundle size exceeds limit (${limits.maxUncompressedBytes} bytes)`,
        "LIMIT_EXCEEDED",
      );
    }
  }
}

export function parseSlidevManifest(rawJson: string): SlidevManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new SlidevBundleValidationError(
      "manifest.json is not valid JSON",
      "INVALID_MANIFEST",
    );
  }

  const result = SlidevManifestSchema.safeParse(parsed);
  if (!result.success) {
    throw new SlidevBundleValidationError(
      `Invalid Slidev manifest: ${result.error.issues.map((i) => i.message).join(", ")}`,
      "INVALID_MANIFEST",
    );
  }
  return result.data;
}
