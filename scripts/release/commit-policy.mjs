#!/usr/bin/env node
/**
 * Official MeetStack Conventional Commits classifier and SemVer policy.
 *
 * Priority: MAJOR > MINOR > PATCH > NONE.
 * Breaking changes always bump MAJOR, including during the 0.x series.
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
    else if (rawType === "fix" || rawType === "perf") impact = "patch";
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

export function nextVersionFromImpact(currentVersion, impact) {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(
    String(currentVersion || "").trim(),
  );
  if (!match) {
    throw new CommitPolicyError(
      "INVALID_STABLE_VERSION",
      `Cannot compute next version from "${currentVersion}": expected stable X.Y.Z.`,
    );
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (impact === "major") return `${major + 1}.0.0`;
  if (impact === "minor") return `${major}.${minor + 1}.0`;
  if (impact === "patch") return `${major}.${minor}.${patch + 1}`;
  if (impact === "none") return `${major}.${minor}.${patch}`;
  throw new CommitPolicyError(
    "INVALID_IMPACT",
    `Unknown release impact "${impact}".`,
  );
}
