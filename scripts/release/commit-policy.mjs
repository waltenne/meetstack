#!/usr/bin/env node
/**
 * Official MeetStack Conventional Commits classifier and SemVer 2.0.0 policy.
 *
 * Priority: MAJOR > MINOR > PATCH > NONE.
 * Uniform policy (including 0.x.y): Breaking changes ALWAYS bump MAJOR.
 * First stable 1.0.0 publication requires explicit maintainer approval
 * (evaluated separately from semantic version calculation).
 */

export const VALID_CONVENTIONAL_TYPES = [
  "feat",
  "fix",
  "perf",
  "docs",
  "ci",
  "chore",
  "test",
  "style",
  "build",
  "refactor",
  "revert",
];

export const IMPACT_ORDER = ["none", "patch", "minor", "major"];

export class CommitPolicyError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CommitPolicyError";
    this.code = code;
  }
}

export function stripHtmlComments(value) {
  const input = String(value ?? "");
  let output = "";
  let cursor = 0;
  for (;;) {
    const start = input.indexOf("<!--", cursor);
    if (start === -1) {
      output += input.slice(cursor);
      break;
    }
    const normalEnd = input.indexOf("-->", start + 4);
    const bangEnd = input.indexOf("--!>", start + 4);
    let end = -1;
    let endLength = 0;
    if (normalEnd !== -1 && (bangEnd === -1 || normalEnd < bangEnd)) {
      end = normalEnd;
      endLength = 3;
    } else if (bangEnd !== -1) {
      end = bangEnd;
      endLength = 4;
    }
    output += input.slice(cursor, start) + " ";
    if (end === -1) break;
    cursor = end + endLength;
  }
  return output;
}

export function sanitizeUntrustedText(value, maxLength = 500) {
  return stripHtmlComments(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function extractBreakingNotes(message) {
  const notes = [];
  const lines = String(message ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^BREAKING[ -]CHANGE:\s*(.*)$/i.exec(lines[index].trim());
    if (!match) continue;
    const parts = [match[1].trim()];
    let cursor = index + 1;
    while (
      cursor < lines.length &&
      lines[cursor].trim() !== "" &&
      !/^[A-Za-z-]+:\s*/.test(lines[cursor].trim())
    ) {
      parts.push(lines[cursor].trim());
      cursor += 1;
    }
    const note = sanitizeUntrustedText(parts.join(" ").trim());
    if (note) notes.push(note);
    index = cursor - 1;
  }
  return notes;
}

/**
 * Parse and classify a single commit message (full message, including footers).
 */
export function classifyCommitMessage(rawMessage) {
  const message = String(rawMessage ?? "")
    .replace(/\r\n?/g, "\n")
    .trim();
  const lines = message.split("\n");
  const header = (lines[0] || "").trim();
  const body = lines.slice(1).join("\n");
  const headerMatch =
    /^([A-Za-z][A-Za-z0-9-]*)(?:(!)?\(([^()\r\n]+)\)|\(([^()\r\n]+)\)(!)?)?(!)?:\s+(\S.*)$/.exec(
      header,
    );

  const breakingNotes = extractBreakingNotes(body);
  const rawType = headerMatch ? headerMatch[1].toLowerCase() : "";
  const validType = VALID_CONVENTIONAL_TYPES.includes(rawType);
  const headerBreaking = Boolean(
    headerMatch && (headerMatch[2] || headerMatch[5] || headerMatch[6]),
  );
  const conventional = Boolean(headerMatch && validType);
  const scope = headerMatch
    ? (headerMatch[3] || headerMatch[4] || "").trim()
    : "";
  const description = headerMatch
    ? sanitizeUntrustedText(headerMatch[7], 1000)
    : sanitizeUntrustedText(header, 1000);
  const breaking = conventional && (headerBreaking || breakingNotes.length > 0);

  let impact = "none";
  if (conventional) {
    if (breaking) impact = "major";
    else if (rawType === "feat") impact = "minor";
    else if (rawType === "fix" || rawType === "perf" || rawType === "revert")
      impact = "patch";
  }

  const validationErrors = [];
  if (!headerMatch) {
    validationErrors.push(
      "Header does not follow Conventional Commits: type(scope)!: description",
    );
  } else if (!validType) {
    validationErrors.push(
      `Unknown Conventional Commit type "${rawType}". Allowed: ${VALID_CONVENTIONAL_TYPES.join(", ")}`,
    );
  }
  if (headerMatch && !description) {
    validationErrors.push("Commit description is empty.");
  }

  return {
    conventional,
    validType,
    type: rawType,
    scope,
    breaking,
    breakingNotes,
    description,
    impact,
    header,
    validationErrors,
  };
}

function maxImpact(impacts) {
  let result = "none";
  for (const impact of impacts) {
    if (IMPACT_ORDER.indexOf(impact) > IMPACT_ORDER.indexOf(result)) {
      result = impact;
    }
  }
  return result;
}

/**
 * Normalize commits from GitHub API, git log, fixtures or plain strings.
 */
export function normalizeCommitInput(input, index = 0) {
  if (typeof input === "string") {
    return {
      sha: `commit-${index + 1}`,
      message: input,
      authorName: "",
      authorLogin: "",
    };
  }
  const commit = input || {};
  const rawMessage =
    commit.message ??
    commit.commit?.message ??
    [commit.subject, commit.body].filter(Boolean).join("\n");
  return {
    sha: String(
      commit.sha ?? commit.oid ?? commit.commit?.sha ?? `commit-${index + 1}`,
    ),
    message: String(rawMessage ?? ""),
    authorName: String(
      commit.authorName ??
        commit.author?.name ??
        commit.author?.login ??
        commit.commit?.author?.name ??
        "",
    ),
    authorLogin: String(
      commit.authorLogin ?? commit.author?.login ?? commit.user?.login ?? "",
    ),
    authorUrl:
      commit.authorUrl ??
      commit.author?.html_url ??
      commit.user?.html_url ??
      null,
    subject:
      commit.subject ??
      String(rawMessage ?? "")
        .split("\n")[0]
        .trim(),
  };
}

/**
 * Classify all commits of a unit (a PR) and return the aggregate impact.
 */
export function classifyCommits(inputs = []) {
  const commits = (Array.isArray(inputs) ? inputs : []).map(
    normalizeCommitInput,
  );
  const classified = commits.map((commit) => {
    const result = classifyCommitMessage(commit.message);
    return {
      sha: commit.sha,
      subject: commit.subject,
      authorName: commit.authorName,
      authorLogin: commit.authorLogin,
      authorUrl: commit.authorUrl,
      message: commit.message,
      ...result,
    };
  });

  const impact = maxImpact(classified.map((item) => item.impact));
  const commitTypes = [
    ...new Set(
      classified.filter((item) => item.conventional).map((item) => item.type),
    ),
  ].sort();
  const nonConventional = classified
    .filter((item) => !item.conventional)
    .map((item) => ({
      sha: item.sha,
      subject: item.subject || item.header,
      errors: item.validationErrors,
    }));
  const breakingChanges = classified.flatMap((item) => {
    if (!item.breaking) return [];
    return item.breakingNotes.length
      ? item.breakingNotes.map((note) => ({
          sha: item.sha,
          note,
          type: item.type,
          scope: item.scope,
        }))
      : [
          {
            sha: item.sha,
            note: item.description,
            type: item.type,
            scope: item.scope,
          },
        ];
  });

  return {
    commits: classified,
    commitCount: classified.length,
    impact,
    breaking: breakingChanges.length > 0,
    breakingChanges,
    commitTypes,
    nonConventional,
  };
}

export const RELEASE_CHANNELS = ["stable", "rc", "beta", "alpha"];

export function nextVersionFromImpact(currentVersion, impact, options = {}) {
  const { channel = "stable" } = options || {};
  if (!RELEASE_CHANNELS.includes(channel)) {
    throw new CommitPolicyError(
      "INVALID_RELEASE_CHANNEL",
      `Unknown release channel "${channel}". Allowed: ${RELEASE_CHANNELS.join(", ")}`,
    );
  }
  const match =
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:alpha|beta|rc)\.(0|[1-9]\d*)))?$/.exec(
      String(currentVersion || "").trim(),
    );
  const PRERELEASE_ORDER = { alpha: 1, beta: 2, rc: 3 };

  if (!match) {
    throw new CommitPolicyError(
      "INVALID_STABLE_VERSION",
      `Cannot compute next version from "${currentVersion}": expected stable X.Y.Z or prerelease X.Y.Z-(alpha|beta|rc).N.`,
    );
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const currentPre = match[4] || null;
  const currentPreChannel = currentPre ? currentPre.split(".")[0] : null;
  const currentPreNum = currentPre ? Number(match[5]) : 0;

  if (!IMPACT_ORDER.includes(impact)) {
    throw new CommitPolicyError(
      "INVALID_IMPACT",
      `Unknown release impact "${impact}".`,
    );
  }

  // Promoting an existing prerelease to stable keeps its base X.Y.Z
  if (currentPre && channel === "stable") {
    return `${major}.${minor}.${patch}`;
  }

  // Advancing within or across prerelease channels
  if (currentPre && channel !== "stable") {
    if (PRERELEASE_ORDER[channel] < PRERELEASE_ORDER[currentPreChannel]) {
      throw new CommitPolicyError(
        "PRERELEASE_REGRESSION",
        `Cannot regress prerelease channel from "${currentPreChannel}" to "${channel}".`,
      );
    }
    if (impact === "none" && currentPreChannel === channel) {
      return `${major}.${minor}.${patch}-${currentPreChannel}.${currentPreNum}`;
    }
    // Escalate base version if impact exceeds current prerelease base
    if (impact === "minor" && patch > 0) {
      return `${major}.${minor + 1}.0-${channel}.1`;
    }
    if (impact === "major" && (minor > 0 || patch > 0)) {
      return `${major + 1}.0.0-${channel}.1`;
    }
    if (currentPreChannel === channel) {
      return `${major}.${minor}.${patch}-${channel}.${currentPreNum + 1}`;
    }
    return `${major}.${minor}.${patch}-${channel}.1`;
  }

  if (impact === "none") return `${major}.${minor}.${patch}`;

  let nextMajor = major;
  let nextMinor = minor;
  let nextPatch = patch;

  if (impact === "major") {
    // Uniform SemVer policy: breaking changes always bump MAJOR (including 0.x.y -> 1.0.0)
    nextMajor = major + 1;
    nextMinor = 0;
    nextPatch = 0;
  } else if (impact === "minor") {
    nextMinor = minor + 1;
    nextPatch = 0;
  } else if (impact === "patch") {
    nextPatch = patch + 1;
  }

  const base = `${nextMajor}.${nextMinor}.${nextPatch}`;
  return channel === "stable" ? base : `${base}-${channel}.1`;
}

/**
 * Compute OCI image tags for a release version and commit SHA.
 * Exact version tags are immutable; channel tags advance per policy.
 * Pre-releases never receive `latest` or `stable`.
 */
export function computeOciTags(version, sha, { channel = "stable" } = {}) {
  const normalized = String(version || "")
    .trim()
    .replace(/^v/, "");
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/.exec(
      normalized,
    );
  if (!match) {
    throw new CommitPolicyError(
      "INVALID_VERSION_FOR_OCI",
      `Cannot compute OCI tags for invalid version "${version}".`,
    );
  }
  const major = match[1];
  const minor = match[2];
  const preChannel = match[4] || null;
  const shortSha = String(sha || "")
    .trim()
    .slice(0, 7);
  const tags = [normalized];

  if (preChannel) {
    tags.push(preChannel);
  } else if (channel === "stable") {
    tags.push(`${major}.${minor}`, "stable", "latest");
  } else {
    tags.push(channel);
  }

  if (shortSha) {
    tags.push(`sha-${shortSha}`);
  }
  return [...new Set(tags)];
}

/**
 * Validate that application version and OCI label version match the release target.
 */
export function validateVersionConsistency({
  releaseVersion,
  appVersion,
  ociVersion,
}) {
  const norm = (v) =>
    String(v || "")
      .trim()
      .replace(/^v/, "");
  const expected = norm(releaseVersion);
  const mismatches = [];
  if (appVersion !== undefined && norm(appVersion) !== expected) {
    mismatches.push(
      `appVersion (${norm(appVersion)}) !== releaseVersion (${expected})`,
    );
  }
  if (ociVersion !== undefined && norm(ociVersion) !== expected) {
    mismatches.push(
      `ociVersion (${norm(ociVersion)}) !== releaseVersion (${expected})`,
    );
  }
  return {
    consistent: mismatches.length === 0,
    expected,
    mismatches,
  };
}

/**
 * Evaluate publication eligibility separately from semantic version calculation.
 * Never silently downgrades a MAJOR bump; blocks only stable 1.0.0 publication
 * when explicit maintainer approval is absent.
 */
export function evaluateReleasePublicationGate({
  currentVersion,
  nextVersion,
  impact,
  channel = "stable",
  breakingChanges = [],
  maintainerMajorApproval = false,
}) {
  const norm = (v) =>
    String(v || "")
      .trim()
      .replace(/^v/, "");
  const cur = norm(currentVersion);
  const next = norm(nextVersion);
  const isFirstStableMajor =
    cur.startsWith("0.") && next === "1.0.0" && channel === "stable";

  if (impact === "none") {
    return {
      currentVersion: cur,
      nextVersion: cur,
      impact: "none",
      channel,
      breakingChanges,
      requiresApproval: false,
      publishEligible: false,
      prereleaseAllowed: false,
      blockReason: "NO RELEASE: no releasable commits detected.",
    };
  }

  if (isFirstStableMajor && !maintainerMajorApproval) {
    return {
      currentVersion: cur,
      nextVersion: "1.0.0",
      impact: "major",
      channel,
      breakingChanges,
      requiresApproval: true,
      publishEligible: false,
      prereleaseAllowed: true,
      blockReason:
        "First stable 1.0.0 release requires explicit maintainer approval. Semantic calculation (MAJOR -> 1.0.0) is preserved; prereleases remain permitted.",
    };
  }

  return {
    currentVersion: cur,
    nextVersion: next,
    impact,
    channel,
    breakingChanges,
    requiresApproval: isFirstStableMajor,
    publishEligible: true,
    prereleaseAllowed: true,
    blockReason: null,
  };
}
