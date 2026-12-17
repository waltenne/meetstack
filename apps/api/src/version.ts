import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function readPackageVersion(): string {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    for (const candidate of [
      path.resolve(here, "../package.json"),
      path.resolve(here, "../../package.json"),
      path.resolve(here, "../../../package.json"),
    ]) {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf8")) as {
        version?: string;
      };
      if (parsed.version) return parsed.version;
    }
  } catch {
    // Fall through to the build metadata fallback.
  }
  return "0.0.0";
}

/**
 * Version displayed by the API. Release builds inject MEETSTACK_BUILD_VERSION
 * so the reported version always matches the published tag/GitHub Release.
 */
export const APP_VERSION =
  process.env.MEETSTACK_BUILD_VERSION ||
  process.env.MEETSTACK_VERSION ||
  readPackageVersion();
