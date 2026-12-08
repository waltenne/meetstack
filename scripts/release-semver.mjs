#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SEMVER_REGEX =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export class ReleaseValidationError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "ReleaseValidationError";
    this.code = code;
  }
}

/**
 * Parse a strict SemVer 2.0.0 string (with optional leading "v").
 * @param {string} input
 */
export function parseSemver(input) {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const prerelease = match[4] ? match[4].split(".") : [];
  const build = match[5] ? match[5].split(".") : [];

  return {
    raw: trimmed,
    version: `${major}.${minor}.${patch}${prerelease.length ? `-${prerelease.join(".")}` : ""}`,
    major,
    minor,
    patch,
    prerelease,
    build,
    isPrerelease: prerelease.length > 0,
  };
}

/**
 * Compare two SemVer 2.0.0 versions (-1, 0, 1).
 * @param {string} a
 * @param {string} b
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    throw new ReleaseValidationError(
      "INVALID_SEMVER",
      `Cannot compare invalid SemVer values: "${a}" vs "${b}"`,
    );
  }

  for (const key of ["major", "minor", "patch"]) {
    if (pa[key] !== pb[key]) {
      return pa[key] > pb[key] ? 1 : -1;
    }
  }

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const idA = pa.prerelease[i];
    const idB = pb.prerelease[i];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    if (idA === idB) continue;

    const numA = /^\d+$/.test(idA);
    const numB = /^\d+$/.test(idB);
    if (numA && numB) {
      return Number(idA) > Number(idB) ? 1 : -1;
    }
    if (numA) return -1;
    if (numB) return 1;
    return idA > idB ? 1 : -1;
  }

  return 0;
}

/**
 * Find the highest stable SemVer tag (excluding pre-release tags).
 * @param {string[]} tags
 */
export function findLatestStableTag(tags) {
  const stable = [];
  for (const tag of tags) {
    const parsed = parseSemver(tag);
    if (parsed && !parsed.isPrerelease) {
      stable.push({ tag: tag.trim(), parsed });
    }
  }
  if (stable.length === 0) return null;
  stable.sort((a, b) => compareSemver(b.parsed.version, a.parsed.version));
  return stable[0].tag;
}

/**
 * Classify conventional commits into a SemVer bump level.
 * During 0.x series, breaking changes bump minor (not 1.0.0) per SemVer 2.0.0 §4.
 * @param {string[]} commits
 * @param {number} currentMajor
 * @returns {"major" | "minor" | "patch" | null}
 */
export function detectBumpFromCommits(commits, currentMajor = 0) {
  let hasBreaking = false;
  let hasFeat = false;
  let hasPatch = false;

  for (const raw of commits) {
    const msg = String(raw || "").trim();
    if (!msg) continue;
    const firstLine = msg.split("\n")[0] || "";

    if (
      /(?:^|\n)BREAKING[- ]CHANGE:/i.test(msg) ||
      /^[a-z]+(?:\([^)]+\))?!:/.test(firstLine)
    ) {
      hasBreaking = true;
    }
    if (/^feat(?:\([^)]+\))?!?:/.test(firstLine)) {
      hasFeat = true;
    } else if (
      /^(?:fix|perf|refactor|revert)(?:\([^)]+\))?!?:/.test(firstLine)
    ) {
      hasPatch = true;
    }
  }

  if (hasBreaking) {
    return currentMajor === 0 ? "minor" : "major";
  }
  if (hasFeat) return "minor";
  if (hasPatch) return "patch";
  return null;
}

/**
 * Extract the release notes section for a given version from CHANGELOG.md.
 * @param {string} changelogContent
 * @param {string} version
 */
export function extractChangelogSection(changelogContent, version) {
  if (!changelogContent || !version) return "";
  const normalized = version.replace(/^v/, "");
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headerRegex = new RegExp(`^## \\[${escaped}\\][^\\n]*\\n`, "m");
  const match = headerRegex.exec(changelogContent);
  if (!match) return "";

  const rest = changelogContent.slice(match.index + match[0].length);
  const nextHeaderIdx = rest.search(/^## \[/m);
  const section = nextHeaderIdx === -1 ? rest : rest.slice(0, nextHeaderIdx);
  return section.trim();
}

/**
 * Compute and validate the next release decision deterministically.
 * @param {{
 *   packageVersion: string,
 *   tags: string[],
 *   tagCommitMap?: Record<string, string>,
 *   headSha: string,
 *   commitsSinceLastTag: string[],
 *   explicitVersion?: string,
 *   changelogContent?: string,
 * }} params
 */
export function computeReleasePlan(params) {
  const {
    packageVersion,
    tags = [],
    tagCommitMap = {},
    headSha,
    commitsSinceLastTag = [],
    explicitVersion = "",
    changelogContent = "",
  } = params;

  const parsedPkg = parseSemver(packageVersion);
  if (!parsedPkg || parsedPkg.isPrerelease) {
    throw new ReleaseValidationError(
      "INVALID_PACKAGE_VERSION",
      `package.json version "${packageVersion}" must be a valid stable SemVer (X.Y.Z).`,
    );
  }

  const lastStableTag = findLatestStableTag(tags);
  const lastStableParsed = lastStableTag ? parseSemver(lastStableTag) : null;

  if (
    lastStableParsed &&
    compareSemver(parsedPkg.version, lastStableParsed.version) < 0
  ) {
    throw new ReleaseValidationError(
      "REGRESSIVE_PACKAGE_VERSION",
      `package.json version ${parsedPkg.version} is lower than latest stable tag ${lastStableTag}.`,
    );
  }

  let targetVersion = "";
  let reason = "";
  const explicitTrimmed = String(explicitVersion || "").trim();

  if (explicitTrimmed) {
    const parsedExplicit = parseSemver(explicitTrimmed);
    if (!parsedExplicit || parsedExplicit.isPrerelease) {
      throw new ReleaseValidationError(
        "INVALID_EXPLICIT_VERSION",
        `Explicit version "${explicitTrimmed}" must be a valid stable SemVer 2.0.0 string (X.Y.Z).`,
      );
    }

    const candidateTag = `v${parsedExplicit.version}`;
    if (tags.includes(candidateTag)) {
      const existingSha = tagCommitMap[candidateTag];
      if (existingSha && headSha && existingSha === headSha) {
        return {
          shouldRelease: false,
          idempotent: true,
          version: parsedExplicit.version,
          tag: candidateTag,
          reason: `Idempotent re-run: ${candidateTag} already points to ${headSha}.`,
          notes: "",
          hasNotes: false,
        };
      }
      throw new ReleaseValidationError(
        "TAG_ALREADY_EXISTS",
        `Tag ${candidateTag} already exists on a different commit (${existingSha || "unknown"}).`,
      );
    }

    if (
      lastStableParsed &&
      compareSemver(parsedExplicit.version, lastStableParsed.version) <= 0
    ) {
      throw new ReleaseValidationError(
        "REGRESSIVE_EXPLICIT_VERSION",
        `Explicit version ${parsedExplicit.version} must be strictly greater than latest stable tag ${lastStableTag}.`,
      );
    }

    targetVersion = parsedExplicit.version;
    reason = "explicit manual SemVer input";
  } else if (!lastStableParsed) {
    targetVersion = parsedPkg.version;
    reason = "initial stable release from package.json";
  } else if (compareSemver(parsedPkg.version, lastStableParsed.version) > 0) {
    targetVersion = parsedPkg.version;
    reason = `explicit version bump in package.json above ${lastStableTag}`;
  } else {
    const bump = detectBumpFromCommits(
      commitsSinceLastTag,
      lastStableParsed.major,
    );
    if (!bump) {
      return {
        shouldRelease: false,
        idempotent: false,
        version: lastStableParsed.version,
        tag: lastStableTag,
        reason: `No releasable conventional commits since ${lastStableTag}.`,
        notes: "",
        hasNotes: false,
      };
    }

    const { major, minor, patch } = lastStableParsed;
    if (bump === "major") targetVersion = `${major + 1}.0.0`;
    else if (bump === "minor") targetVersion = `${major}.${minor + 1}.0`;
    else targetVersion = `${major}.${minor}.${patch + 1}`;

    reason = `${bump} bump from conventional commits since ${lastStableTag}${
      major === 0 ? " (0.x policy)" : ""
    }`;
  }

  const tag = `v${targetVersion}`;
  if (tags.includes(tag)) {
    const existingSha = tagCommitMap[tag];
    if (existingSha && headSha && existingSha === headSha) {
      return {
        shouldRelease: false,
        idempotent: true,
        version: targetVersion,
        tag,
        reason: `Idempotent re-run: ${tag} already points to ${headSha}.`,
        notes: "",
        hasNotes: false,
      };
    }
    throw new ReleaseValidationError(
      "TAG_ALREADY_EXISTS",
      `Tag ${tag} already exists on a different commit (${existingSha || "unknown"}).`,
    );
  }

  const notes = extractChangelogSection(changelogContent, targetVersion);
  return {
    shouldRelease: true,
    idempotent: false,
    version: targetVersion,
    tag,
    reason,
    notes,
    hasNotes: notes.length > 0,
  };
}

function runCli() {
  const pkgPath = path.resolve(process.cwd(), "package.json");
  const changelogPath = path.resolve(process.cwd(), "CHANGELOG.md");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const changelogContent = fs.existsSync(changelogPath)
    ? fs.readFileSync(changelogPath, "utf8")
    : "";

  const headSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  const tagsRaw = execSync("git tag --list 'v*'", { encoding: "utf8" }).trim();
  const tags = tagsRaw
    ? tagsRaw
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  /** @type {Record<string, string>} */
  const tagCommitMap = {};
  for (const tag of tags) {
    try {
      tagCommitMap[tag] = execSync(`git rev-list -n 1 "${tag}"`, {
        encoding: "utf8",
      }).trim();
    } catch {
      // ignore unresolvable tags
    }
  }

  const lastStableTag = findLatestStableTag(tags);
  let commitsSinceLastTag = [];
  if (lastStableTag) {
    const log = execSync(
      `git log "${lastStableTag}..HEAD" --pretty=format:%s%n%b%n---MEETSTACK_COMMIT_END---`,
      { encoding: "utf8" },
    );
    commitsSinceLastTag = log
      .split("---MEETSTACK_COMMIT_END---")
      .map((c) => c.trim())
      .filter(Boolean);
  }

  const plan = computeReleasePlan({
    packageVersion: String(pkg.version || ""),
    tags,
    tagCommitMap,
    headSha,
    commitsSinceLastTag,
    explicitVersion: process.env.INPUT_VERSION || "",
    changelogContent,
  });

  if (plan.hasNotes) {
    const notesPath = process.env.RELEASE_NOTES_PATH || "/tmp/release-notes.md";
    fs.writeFileSync(notesPath, `${plan.notes}\n`, "utf8");
  }

  if (process.env.GITHUB_OUTPUT) {
    const out = [
      `should_release=${plan.shouldRelease}`,
      `idempotent=${plan.idempotent}`,
      `version=${plan.version}`,
      `tag=${plan.tag}`,
      `has_notes=${plan.hasNotes}`,
      `head_sha=${headSha}`,
    ].join("\n");
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `${out}\n`, "utf8");
  }

  console.log(
    JSON.stringify(
      {
        shouldRelease: plan.shouldRelease,
        idempotent: plan.idempotent,
        version: plan.version,
        tag: plan.tag,
        reason: plan.reason,
        hasNotes: plan.hasNotes,
        headSha,
      },
      null,
      2,
    ),
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  try {
    runCli();
  } catch (err) {
    const code = err instanceof ReleaseValidationError ? err.code : "ERROR";
    console.error(`[release-semver:${code}] ${err.message}`);
    process.exit(1);
  }
}
