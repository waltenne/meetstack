#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareSemver,
  findLatestStableTag,
  parseSemver,
} from "../release-semver.mjs";
import { sanitizeUntrustedText } from "./commit-policy.mjs";

export const GENERATOR_VERSION = "1.0.0";
export const MANIFEST_SCHEMA_VERSION = "1.0.0";
export const REPO_URL = "https://github.com/waltenne/meetstack";
export const MANIFEST_PATH = "docs/releases/releases-manifest.json";
export const RELEASE_STATE_PATH = "docs/releases/release-state.json";
export const RELEASE_INDEX_PATH = "docs/releases/README.md";
export const CHANGELOG_PATH = "CHANGELOG.md";
export const RELEASE_INDEX_START = "<!-- release-index:start -->";
export const RELEASE_INDEX_END = "<!-- release-index:end -->";
export const README_VERSION_START = "<!-- release-current:start -->";
export const README_VERSION_END = "<!-- release-current:end -->";
export const LOCALES = ["pt-BR", "en"];

export class ReleaseDocsError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "ReleaseDocsError";
    this.code = code;
  }
}

export const CATEGORY_DEFINITIONS = [
  {
    key: "features",
    labels: ["feature", "features", "enhancement"],
    heading: { en: "New Features", "pt-BR": "Novas funcionalidades" },
    changelog: "Added",
  },
  {
    key: "improvements",
    labels: ["improvement", "improvements", "refactor"],
    heading: { en: "Improvements", "pt-BR": "Melhorias" },
    changelog: "Changed",
  },
  {
    key: "ui",
    labels: ["ui", "ux", "ui-ux", "accessibility", "design"],
    heading: { en: "UI and Experience", "pt-BR": "Interface e experiência" },
    changelog: "UI & Experience",
  },
  {
    key: "fixes",
    labels: ["bug", "bugfix", "fix"],
    heading: { en: "Bug Fixes", "pt-BR": "Correções de bugs" },
    changelog: "Fixed",
  },
  {
    key: "security",
    labels: ["security"],
    heading: { en: "Security Fixes", "pt-BR": "Correções de segurança" },
    changelog: "Security",
  },
  {
    key: "infrastructure",
    labels: ["infrastructure", "docker", "ci", "deployment"],
    heading: { en: "Maintenance", "pt-BR": "Manutenção" },
    changelog: "Maintenance",
  },
  {
    key: "performance",
    labels: ["performance", "perf"],
    heading: {
      en: "Performance Improvements",
      "pt-BR": "Melhorias de desempenho",
    },
    changelog: "Performance",
  },
  {
    key: "documentation",
    labels: ["documentation", "docs"],
    heading: { en: "Documentation", "pt-BR": "Documentação" },
    changelog: "Documentation",
  },
  {
    key: "testing",
    labels: ["test", "tests", "testing", "quality"],
    heading: { en: "Testing & Quality", "pt-BR": "Testes e qualidade" },
    changelog: "Testing & Quality",
  },
  {
    key: "dependencies",
    labels: ["dependencies", "deps"],
    heading: { en: "Dependencies", "pt-BR": "Dependências" },
    changelog: "Dependencies",
  },
];

export const EXTRA_SECTIONS = {
  breakingChanges: {
    heading: { en: "Breaking Changes", "pt-BR": "Mudanças incompatíveis" },
    changelog: "Breaking Changes",
  },
  migrations: {
    heading: { en: "Migrations", "pt-BR": "Migrações" },
    changelog: "Migrations",
  },
  deprecations: {
    heading: { en: "Deprecations", "pt-BR": "Depreciações" },
    changelog: "Deprecated",
  },
  knownLimitations: {
    heading: { en: "Known Limitations", "pt-BR": "Limitações conhecidas" },
    changelog: "Known Limitations",
  },
};

const LABEL_TO_CATEGORY = new Map(
  CATEGORY_DEFINITIONS.flatMap((category) =>
    category.labels.map((label) => [label, category.key]),
  ),
);

function text(value) {
  return typeof value === "string" ? value : "";
}

export function normalizeWhitespace(value) {
  return text(value)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugifyHeading(value) {
  return normalizeWhitespace(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isPlaceholderValue(value) {
  const normalized = slugifyHeading(value);
  return (
    !normalized ||
    ["none", "not applicable", "na", "n a", "no", "skip"].includes(normalized)
  );
}

function stripCheckbox(value) {
  return normalizeWhitespace(
    text(value)
      .replace(/^\s*[-*+]\s+\[[ xX]\]\s*/gm, "")
      .replace(/^\s*\[[ xX]\]\s*/gm, ""),
  );
}

function parseMarkdownSections(markdown) {
  const sections = new Map();
  const lines = text(markdown).replace(/\r\n?/g, "\n").split("\n");
  let currentTitle = null;
  let buffer = [];
  const flush = () => {
    if (currentTitle)
      sections.set(slugifyHeading(currentTitle), buffer.join("\n"));
  };
  let fence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) fence = !fence;
    const heading = !fence
      ? /^\s{0,3}(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line)
      : null;
    if (heading) {
      flush();
      currentTitle = heading[2];
      buffer = [];
      continue;
    }
    if (currentTitle) buffer.push(line);
  }
  flush();
  return sections;
}

function pickSection(sections, aliases) {
  for (const [key, value] of sections.entries()) {
    if (
      aliases.some(
        (alias) =>
          key === alias ||
          key.startsWith(`${alias} `) ||
          key.endsWith(` ${alias}`),
      )
    ) {
      return value;
    }
  }
  return "";
}

function parseLabeledFields(raw) {
  const result = {};
  const normalized = text(raw).replace(/\r\n?/g, "\n");
  const labels = [
    [
      "ptBR",
      /^\*{0,2}(?:PT[- ]?BR|Portugu[eê]s(?: \(Brasil\))?)\*{0,2}\s*:\s*\*{0,2}\s*/i,
    ],
    ["en", /^\*{0,2}(?:EN|English)\*{0,2}\s*:\s*\*{0,2}\s*/i],
  ];
  const lines = normalized.split("\n");
  let current = null;
  let buffer = [];
  const flush = () => {
    if (current) result[current] = buffer.join("\n").trim();
    buffer = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    const matched = labels.find(([, regex]) => regex.test(trimmed));
    if (matched) {
      flush();
      current = matched[0];
      const rest = trimmed.replace(matched[1], "").trim();
      if (rest) buffer.push(rest);
      continue;
    }
    if (current) buffer.push(line);
  }
  flush();
  return result;
}

function parseLocalized(raw) {
  const fields = parseLabeledFields(raw);
  if (fields.ptBR !== undefined || fields.en !== undefined) {
    const pt = stripCheckbox(fields.ptBR || "");
    const en = stripCheckbox(fields.en || "");
    return {
      "pt-BR": isPlaceholderValue(pt) ? null : pt || null,
      en: isPlaceholderValue(en) ? null : en || null,
    };
  }
  const single = stripCheckbox(raw);
  if (isPlaceholderValue(single)) return { "pt-BR": null, en: null };
  return { "pt-BR": null, en: single };
}

function parseLocalizedList(raw) {
  const fields = parseLabeledFields(raw);
  const parseItems = (value) =>
    text(value)
      .split("\n")
      .flatMap((line) => {
        const normalized = line.trim().replace(/^[-*+]\s+|^\d+\.\s+/, "");
        if (!normalized) return [];
        return [stripCheckbox(normalized)];
      })
      .filter((item) => item && !isPlaceholderValue(item));
  if (fields.ptBR !== undefined || fields.en !== undefined) {
    return {
      "pt-BR": parseItems(fields.ptBR || ""),
      en: parseItems(fields.en || ""),
    };
  }
  const single = parseItems(raw);
  return { "pt-BR": [], en: single };
}

export function parsePullRequestMetadata(body) {
  const sections = parseMarkdownSections(body);
  const releaseNotes = parseLocalized(
    pickSection(sections, [
      "release notes",
      "release note",
      "notas de lancamento",
      "notas de versao",
    ])
      .split("\n")
      .filter(
        (line) =>
          !/^\s*[-*+]?\s*\[[ xX]\]\s*(?:Internal[- ]only|Altera[cç][aã]o exclusivamente interna)/i.test(
            line,
          ),
      )
      .join("\n"),
  );
  const breaking = parseLocalizedList(
    pickSection(sections, [
      "breaking changes",
      "mudancas incompatíveis",
      "mudancas incompatibilidade",
    ]),
  );
  const migrations = parseLocalizedList(
    pickSection(sections, ["migrations", "migracoes"]),
  );
  const deprecations = parseLocalizedList(
    pickSection(sections, ["deprecations", "depreciacoes"]),
  );
  const knownLimitations = parseLocalizedList(
    pickSection(sections, [
      "known limitations",
      "limitacoes conhecidas",
      "limitations",
    ]),
  );
  const internalOnly =
    /^\s*[-*+]?\s*\[[xX]\]\s*(?:Internal[- ]only|Altera[cç][aã]o exclusivamente interna)/m.test(
      text(body),
    ) ||
    /^\s*\*\*Internal[- ]only(?:\s*\([^)]*\))?:?\*\*\s*(?:yes|sim|true)\b/im.test(
      text(body),
    );
  return {
    releaseNotes,
    breaking,
    migrations,
    deprecations,
    knownLimitations,
    internalOnly,
  };
}

export function normalizeLabels(labels) {
  const list = Array.isArray(labels) ? labels : [];
  return list
    .map((label) =>
      typeof label === "string"
        ? label
        : text(label?.name || label?.label || label?.id),
    )
    .map((label) => label.trim().toLowerCase())
    .filter(Boolean);
}

export function classifyCommitType({
  type,
  scope = "",
  labels = [],
  subject = "",
}) {
  const normalizedType = text(type).toLowerCase();
  const normalizedScope = text(scope).toLowerCase();
  const labelCategory = [...labels]
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((label) => LABEL_TO_CATEGORY.get(label))
    .find(Boolean);

  if (labels.includes("skip-changelog") || labels.includes("internal")) {
    return null;
  }
  if (
    labels.includes("security") ||
    normalizedScope === "security" ||
    normalizedType === "security"
  ) {
    return "security";
  }
  if (
    labels.includes("dependencies") ||
    labels.includes("deps") ||
    /^(?:chore|build|fix|perf)\((?:deps|dependencies)\):/.test(subject) ||
    /dependabot|bump\s+.+\s+from\s+.+\s+to/i.test(subject)
  ) {
    return "dependencies";
  }
  if (
    labels.includes("infrastructure") ||
    labels.includes("docker") ||
    labels.includes("ci") ||
    [
      "ci",
      "docker",
      "infra",
      "infrastructure",
      "deployment",
      "release",
    ].includes(normalizedScope)
  ) {
    return "infrastructure";
  }
  if (labelCategory) return labelCategory;
  if (
    ["ui", "ux", "design", "accessibility", "a11y", "docs-ui"].includes(
      normalizedScope,
    )
  ) {
    return "ui";
  }
  if (normalizedType === "feat") return "features";
  if (normalizedType === "fix") return "fixes";
  if (normalizedType === "perf") return "performance";
  if (normalizedType === "docs") return "documentation";
  if (normalizedType === "test") return "testing";
  if (["refactor", "style", "revert"].includes(normalizedType))
    return "improvements";
  if (["build", "ci", "chore"].includes(normalizedType)) {
    if (normalizedType === "chore" && !normalizedScope) return "improvements";
    return normalizedScope ? "infrastructure" : null;
  }
  if (normalizedType === "migration") return "migrations";
  if (normalizedType === "deprecate" || normalizedType === "deprecation")
    return "deprecations";
  return null;
}

export function classifyCommit(commit) {
  const subject = text(commit.subject).trim();
  const conventional =
    /^([a-zA-Z]+)(?:(!)?\(([^)]+)\)|\(([^)]+)\)(!)?)?(!)?:\s+(.+)$/.exec(
      subject,
    );
  const description = normalizeWhitespace(
    conventional ? conventional[7] : subject,
  );
  const type = conventional ? conventional[1].toLowerCase() : "";
  const scope = conventional ? conventional[3] || conventional[4] || "" : "";
  const body = text(commit.body);
  const breaking =
    Boolean(
      conventional && (conventional[2] || conventional[5] || conventional[6]),
    ) || /(?:^|\n)BREAKING[- ]CHANGE:\s*\S/i.test(body);
  return {
    type,
    scope,
    breaking,
    description,
    conventional: Boolean(conventional),
  };
}

export function extractCommitBreakingNotes(body) {
  const notes = [];
  const regex = /(?:^|\n)BREAKING[- ]CHANGE:\s*([^\n]+)/gi;
  let match;
  while ((match = regex.exec(text(body))) !== null) {
    const value = normalizeWhitespace(match[1]);
    if (value) notes.push(value);
  }
  return notes;
}

export function extractCommitLabelValue(body, labels) {
  const values = [];
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|\\n)${escaped}:\\s*([^\\n]+)`, "gi");
    let match;
    while ((match = regex.exec(text(body))) !== null) {
      const value = normalizeWhitespace(match[1]);
      if (value && !isPlaceholderValue(value)) values.push(value);
    }
  }
  return values;
}

export function validateTargetVersion(version, releaseType = "stable") {
  const parsed = parseSemver(version);
  if (!parsed) {
    throw new ReleaseDocsError(
      "INVALID_VERSION",
      `Version "${version}" is not a valid SemVer 2.0.0 string.`,
    );
  }
  if (releaseType === "stable" && parsed.isPrerelease) {
    throw new ReleaseDocsError(
      "RELEASE_TYPE_MISMATCH",
      `Version "${version}" is a pre-release but release_type is stable.`,
    );
  }
  if (releaseType === "prerelease" && !parsed.isPrerelease) {
    throw new ReleaseDocsError(
      "RELEASE_TYPE_MISMATCH",
      `Version "${version}" is stable but release_type is prerelease.`,
    );
  }
  return parsed;
}

export function classifyVersionChange(previousVersion, version) {
  const previous = previousVersion ? parseSemver(previousVersion) : null;
  const current = parseSemver(version);
  if (!current) {
    throw new ReleaseDocsError(
      "INVALID_VERSION",
      `Version "${version}" is not a valid SemVer 2.0.0 string.`,
    );
  }
  if (!previous) {
    return {
      base: "initial",
      bump: null,
      isPrerelease: current.isPrerelease,
    };
  }
  const baseCurrent = parseSemver(
    `${current.major}.${current.minor}.${current.patch}`,
  );
  let bump = null;
  if (compareSemver(current.version, previous.version) <= 0) {
    throw new ReleaseDocsError(
      "NON_INCREMENTAL_VERSION",
      `Version ${version} must be greater than previous version ${previousVersion}.`,
    );
  }
  if (current.major > previous.major) bump = "major";
  else if (current.minor > previous.minor) bump = "minor";
  else if (current.patch > previous.patch) bump = "patch";
  else bump = "prerelease";
  return {
    base: current.isPrerelease ? "prerelease" : "stable",
    bump,
    isPrerelease: current.isPrerelease,
    baseVersion: baseCurrent.version,
  };
}

function normalizePr(pr) {
  const meta = parsePullRequestMetadata(pr.body);
  const author =
    pr.author && typeof pr.author === "object"
      ? pr.author
      : typeof pr.author === "string"
        ? { login: pr.author.replace(/^@/, "") }
        : null;
  const authorLogin =
    pr.authorLogin ||
    author?.login ||
    (typeof pr.author === "string" ? pr.author.replace(/^@/, "") : "");
  return {
    number: pr.number ?? null,
    title: text(pr.title).trim(),
    body: text(pr.body),
    url: text(pr.url) || (pr.number ? `${REPO_URL}/pull/${pr.number}` : null),
    labels: normalizeLabels(pr.labels),
    mergeCommit:
      typeof pr.mergeCommit === "string"
        ? pr.mergeCommit
        : text(pr.mergeCommit?.oid) || text(pr.mergeCommit?.sha),
    commits: Array.isArray(pr.commits) ? pr.commits : [],
    authorLogin,
    authorUrl:
      pr.authorUrl ||
      author?.html_url ||
      (authorLogin ? `https://github.com/${authorLogin}` : null),
    authorName: pr.authorName || author?.name || authorLogin || "",
    mergedAt: pr.mergedAt || pr.merged_at || null,
    ...meta,
  };
}

function normalizedTitle(value) {
  return text(value)
    .toLowerCase()
    .replace(/\s*\(#\d+\)\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function findPullRequestForCommit(commit, pulls) {
  const sha = text(commit.sha);
  const title = normalizedTitle(commit.subject);
  for (const pr of pulls) {
    if (
      (pr.mergeCommit && pr.mergeCommit === sha) ||
      (Array.isArray(pr.commits) &&
        pr.commits.some(
          (item) =>
            item === sha || item?.sha === sha || item?.commit?.sha === sha,
        ))
    ) {
      return pr;
    }
    if (title && normalizedTitle(pr.title) === title) return pr;
  }
  return null;
}

function localizedOrPending(
  localized,
  fallback,
  kind,
  id,
  pending,
  bilingualFallback = false,
) {
  const en = localized?.en || fallback || "";
  const pt = localized?.["pt-BR"] || (bilingualFallback && en ? en : null);
  if (!pt && en) {
    pending.push({ kind, id, sourceLocale: "en", text: en });
  }
  return { en, "pt-BR": pt };
}

function sortLocalizedList(list) {
  return [...new Set(list.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
}

function dedupeLocalizedItems(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const key = `${item.en}\u0000${item["pt-BR"] || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function buildStructuredChanges({
  commits = [],
  pullRequests = [],
  fixtureLimitations = null,
  bilingualFallback = false,
  contributorDetails = null,
} = {}) {
  const pulls = (pullRequests || []).map(normalizePr);
  const categories = Object.fromEntries(
    CATEGORY_DEFINITIONS.map(({ key }) => [key, []]),
  );
  const extras = {
    breakingChanges: [],
    migrations: [],
    deprecations: [],
    knownLimitations: [],
  };
  const pending = [];
  const usedPrNotes = new Set();
  const usedPrExtras = new Set();
  const contributorNames = new Set();
  const usedPrAuthors = new Set();
  const contributorMap = new Map();
  const addContributor = ({
    login,
    name,
    url,
    prNumber,
    prUrl,
    sha,
    subject,
  }) => {
    const safeLogin = login
      ? sanitizeUntrustedText(String(login).replace(/^@/, ""), 100)
      : null;
    const safeName = sanitizeUntrustedText(
      String(name || safeLogin || ""),
      160,
    );
    const safeUrl =
      typeof url === "string" &&
      /^https:\/\/github\.com\/[A-Za-z0-9_.-]+$/.test(url)
        ? url
        : safeLogin
          ? `https://github.com/${safeLogin}`
          : null;
    const key = safeLogin || safeName;
    if (!key) return;
    if (!contributorMap.has(key)) {
      contributorMap.set(key, {
        login: safeLogin || null,
        name: safeName || safeLogin || null,
        url: safeUrl,
        pullRequests: [],
        commits: [],
      });
    }
    const record = contributorMap.get(key);
    if (prNumber && !record.pullRequests.some((p) => p.number === prNumber)) {
      record.pullRequests.push({ number: prNumber, url: prUrl || null });
    }
    if (sha && !record.commits.some((c) => c.sha === sha)) {
      record.commits.push({ sha, subject: subject || "" });
    }
  };

  const sortedCommits = [...commits].sort((a, b) => {
    const shaA = text(a.sha);
    const shaB = text(b.sha);
    if (shaA !== shaB) return shaA.localeCompare(shaB, "en");
    return text(a.subject).localeCompare(text(b.subject), "en");
  });

  for (const rawCommit of sortedCommits) {
    const commit = {
      sha: text(rawCommit.sha),
      subject: text(rawCommit.subject).trim(),
      body: text(rawCommit.body),
      author: text(rawCommit.author).trim(),
      authorLogin: text(rawCommit.authorLogin).trim().replace(/^@/, ""),
      authorUrl: text(rawCommit.authorUrl).trim() || null,
    };
    if (!commit.subject || /^Merge\s+/i.test(commit.subject)) continue;
    const pr = findPullRequestForCommit(commit, pulls);
    if (commit.author) contributorNames.add(commit.author);
    if (commit.authorLogin || commit.author) {
      addContributor({
        login:
          commit.authorLogin ||
          (pr?.authorLogin === commit.author ? pr.authorLogin : ""),
        name: commit.author,
        url: commit.authorUrl,
        prNumber: pr?.number,
        prUrl: pr?.url,
        sha: commit.sha,
        subject: commit.subject,
      });
    }
    if (pr?.authorLogin && !usedPrAuthors.has(pr.number)) {
      usedPrAuthors.add(pr.number);
      addContributor({
        login: pr.authorLogin,
        name: pr.authorName || pr.authorLogin,
        url: pr.authorUrl,
        prNumber: pr.number,
        prUrl: pr.url,
      });
    }
    if (pr?.internalOnly || pr?.labels.includes("skip-changelog")) continue;
    const labels = pr?.labels || normalizeLabels(rawCommit.labels);
    const parsed = classifyCommit(commit);
    const category = classifyCommitType({
      type: parsed.type,
      scope: parsed.scope,
      labels,
      subject: commit.subject,
    });
    if (!category) {
      if (parsed.breaking) {
        // Breaking-only changes still need release documentation.
      } else {
        continue;
      }
    }

    const id = pr?.number ? `pr-${pr.number}` : commit.sha || commit.subject;
    const prKey = pr?.number ?? id;
    let description;
    if (
      pr &&
      (pr.releaseNotes.en || pr.releaseNotes["pt-BR"]) &&
      !usedPrNotes.has(prKey)
    ) {
      usedPrNotes.add(prKey);
      description = localizedOrPending(
        pr.releaseNotes,
        parsed.description,
        "release-note",
        id,
        pending,
        bilingualFallback,
      );
    } else if (
      pr &&
      (pr.releaseNotes.en || pr.releaseNotes["pt-BR"]) &&
      usedPrNotes.has(prKey)
    ) {
      continue;
    } else {
      description = localizedOrPending(
        null,
        parsed.description,
        "release-note",
        id,
        pending,
        bilingualFallback,
      );
    }
    if (!description.en) continue;

    const targetCategory =
      category === "migrations" || category === "deprecations"
        ? null
        : category || "improvements";
    if (targetCategory) {
      categories[targetCategory].push({
        id,
        sha: commit.sha,
        prNumber: pr?.number ?? null,
        prUrl: pr?.url || null,
        prAuthor: pr?.authorLogin || null,
        prAuthorUrl: pr?.authorUrl || null,
        labels,
        scope: parsed.scope || null,
        description,
        breaking: parsed.breaking || Boolean(pr?.breakingChanges?.en?.length),
      });
    }

    if (parsed.breaking) {
      const note = extractCommitBreakingNotes(commit.body);
      const source = note.length
        ? { en: note.join("; "), "pt-BR": null }
        : { en: parsed.description, "pt-BR": description["pt-BR"] };
      extras.breakingChanges.push({
        id,
        ...localizedOrPending(
          note.length ? null : description,
          source.en,
          "breaking-change",
          id,
          pending,
          bilingualFallback,
        ),
        prNumber: pr?.number ?? null,
        prUrl: pr?.url || null,
        prAuthor: pr?.authorLogin || null,
        prAuthorUrl: pr?.authorUrl || null,
      });
    }

    for (const value of extractCommitLabelValue(commit.body, [
      "MIGRATION",
      "MIGRATIONS",
    ])) {
      extras.migrations.push({
        id,
        ...localizedOrPending(
          null,
          value,
          "migration",
          id,
          pending,
          bilingualFallback,
        ),
        prNumber: pr?.number ?? null,
        prUrl: pr?.url || null,
        prAuthor: pr?.authorLogin || null,
        prAuthorUrl: pr?.authorUrl || null,
      });
    }
    for (const value of extractCommitLabelValue(commit.body, [
      "DEPRECATION",
      "DEPRECATIONS",
    ])) {
      extras.deprecations.push({
        id,
        ...localizedOrPending(
          null,
          value,
          "deprecation",
          id,
          pending,
          bilingualFallback,
        ),
        prNumber: pr?.number ?? null,
        prUrl: pr?.url || null,
        prAuthor: pr?.authorLogin || null,
        prAuthorUrl: pr?.authorUrl || null,
      });
    }

    if (pr && !usedPrExtras.has(prKey)) {
      usedPrExtras.add(prKey);
      const addList = (key, items, kind) => {
        const enList = items?.en?.length ? items.en : [];
        const ptList = items?.["pt-BR"]?.length ? items["pt-BR"] : [];
        const max = Math.max(enList.length, ptList.length);
        for (let index = 0; index < max; index += 1) {
          const en = enList[index] || "";
          const pt = ptList[index] || "";
          // Alternate pairing when lists differ in order is deterministic.
          const localized = {
            en: en || pt || "",
            "pt-BR": pt || null,
          };
          if (!localized.en) continue;
          extras[key].push({
            id: `${id}-${kind}-${index + 1}`,
            ...localizedOrPending(
              localized,
              localized.en,
              kind,
              `${id}-${index + 1}`,
              pending,
              bilingualFallback,
            ),
            prNumber: pr.number,
            prUrl: pr.url,
            prAuthor: pr.authorLogin || null,
            prAuthorUrl: pr.authorUrl || null,
          });
        }
      };
      addList("breakingChanges", pr.breaking, "breaking-change");
      addList("migrations", pr.migrations, "migration");
      addList("deprecations", pr.deprecations, "deprecation");
      addList("knownLimitations", pr.knownLimitations, "known-limitation");
    }
  }

  if (fixtureLimitations && typeof fixtureLimitations === "object") {
    const en = Array.isArray(fixtureLimitations.en)
      ? fixtureLimitations.en
      : [];
    const pt = Array.isArray(fixtureLimitations["pt-BR"])
      ? fixtureLimitations["pt-BR"]
      : [];
    const max = Math.max(en.length, pt.length);
    for (let index = 0; index < max; index += 1) {
      const enValue = normalizeWhitespace(en[index] || "");
      const ptValue = normalizeWhitespace(pt[index] || "");
      if (!enValue && !ptValue) continue;
      extras.knownLimitations.push({
        id: `manifest-limitation-${index + 1}`,
        en: enValue || ptValue,
        "pt-BR": ptValue || null,
      });
      if (!ptValue && enValue) {
        pending.push({
          kind: "known-limitation",
          id: `manifest-limitation-${index + 1}`,
          sourceLocale: "en",
          text: enValue,
        });
      }
    }
  }

  if (Array.isArray(contributorDetails)) {
    for (const contributor of contributorDetails) {
      if (!contributor) continue;
      const login = text(contributor.login).replace(/^@/, "");
      const name = text(contributor.name) || login;
      for (const pr of contributor.pullRequests || []) {
        if (pr?.number) {
          addContributor({
            login,
            name,
            url: contributor.url,
            prNumber: pr.number,
            prUrl: pr.url,
          });
        }
      }
      if (!(contributor.pullRequests || []).length) {
        addContributor({ login, name, url: contributor.url });
      }
      for (const commit of contributor.commits || []) {
        addContributor({
          login,
          name,
          url: contributor.url,
          sha: commit.sha,
          subject: commit.subject,
        });
      }
    }
  }

  for (const category of Object.values(categories)) {
    category.sort((a, b) => {
      const scopeCompare = (a.scope || "").localeCompare(b.scope || "", "en");
      if (scopeCompare !== 0) return scopeCompare;
      const descCompare = a.description.en.localeCompare(
        b.description.en,
        "en",
      );
      if (descCompare !== 0) return descCompare;
      return a.id.localeCompare(b.id, "en");
    });
  }
  for (const key of Object.keys(extras)) {
    extras[key] = dedupeLocalizedItems(extras[key]).sort((a, b) => {
      const compare = a.en.localeCompare(b.en, "en");
      if (compare !== 0) return compare;
      return a.id.localeCompare(b.id, "en");
    });
  }

  const dedupedPending = [];
  const pendingKeys = new Set();
  for (const item of pending) {
    const key = `${item.kind}\u0000${item.id}\u0000${item.text}`;
    if (pendingKeys.has(key)) continue;
    pendingKeys.add(key);
    dedupedPending.push(item);
  }

  const changeCount =
    Object.values(categories).reduce((sum, list) => sum + list.length, 0) +
    extras.breakingChanges.length +
    extras.migrations.length +
    extras.deprecations.length;

  const contributorList = [...contributorMap.values()]
    .map((item) => ({
      ...item,
      pullRequests: item.pullRequests.sort(
        (a, b) => Number(a.number) - Number(b.number),
      ),
      commits: item.commits.sort((a, b) =>
        String(a.sha).localeCompare(String(b.sha), "en"),
      ),
    }))
    .sort((a, b) =>
      String(a.login || a.name).localeCompare(String(b.login || b.name), "en"),
    );
  for (const contributor of contributorList) {
    if (contributor.login) contributorNames.add(contributor.login);
  }

  return {
    categories,
    breakingChanges: extras.breakingChanges,
    migrations: extras.migrations,
    deprecations: extras.deprecations,
    knownLimitations: sortByLocalized((en) => en, extras.knownLimitations),
    contributors: [...contributorNames].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
    contributorDetails: contributorList,
    translationPending: dedupedPending,
    changeCount,
  };
}

function sortByLocalized(selector, list) {
  return [...list].sort((a, b) =>
    selector(a.en).localeCompare(selector(b.en), "en"),
  );
}

function formatAuthorSuffix(entry, locale) {
  if (!entry.prAuthor) return "";
  const label = locale === "pt-BR" ? "por" : "by";
  const author = entry.prAuthorUrl
    ? `[@${entry.prAuthor}](${entry.prAuthorUrl})`
    : `@${entry.prAuthor}`;
  return ` — ${label} ${author}`;
}

function formatEntryItem(entry, locale, includePr = true) {
  const description = entry.description?.[locale];
  const source = entry.description?.en || entry.en || "";
  const pending = !description && source;
  const content = pending
    ? locale === "pt-BR"
      ? `_Tradução pendente (EN):_ ${source}`
      : source
    : description || source;
  const prLink =
    includePr && entry.prNumber && entry.prUrl
      ? ` ([#${entry.prNumber}](${entry.prUrl}))`
      : "";
  return `- ${content}${prLink}${formatAuthorSuffix(entry, locale)}`;
}

function formatExtraItem(item, locale, includePr = true) {
  const source = item.en || "";
  const pending = !item[locale] && source;
  const content = pending
    ? locale === "pt-BR"
      ? `_Tradução pendente (EN):_ ${source}`
      : source
    : item[locale] || source;
  const prLink =
    includePr && item.prNumber && item.prUrl
      ? ` ([#${item.prNumber}](${item.prUrl}))`
      : "";
  return `- ${content}${prLink}${formatAuthorSuffix(item, locale)}`;
}

function formatContributorDetail(contributor, locale) {
  const label = contributor.login
    ? contributor.url
      ? `[@${contributor.login}](${contributor.url})`
      : `@${contributor.login}`
    : contributor.name;
  const prLinks = (contributor.pullRequests || [])
    .filter((pr) => pr.number)
    .map((pr) =>
      pr.url
        ? `[#${pr.number}](${pr.url})`
        : locale === "pt-BR"
          ? `PR #${pr.number}`
          : `PR #${pr.number}`,
    );
  const commitShas = (contributor.commits || [])
    .map((commit) => commit.sha)
    .filter(Boolean)
    .slice(0, 5)
    .map((sha) => `\`${String(sha).slice(0, 7)}\``);
  const details = [];
  if (prLinks.length) {
    details.push(`${locale === "pt-BR" ? "PR" : "PR"} ${prLinks.join(", ")}`);
  }
  if (commitShas.length) {
    details.push(
      `${locale === "pt-BR" ? "commits" : "commits"}: ${commitShas.join(", ")}`,
    );
  }
  return details.length ? `- ${label} — ${details.join(" · ")}` : `- ${label}`;
}

function localizedSummary(structured, releaseType) {
  const total = structured.changeCount;
  const featureCount = structured.categories.features.length;
  const improvementCount =
    structured.categories.improvements.length +
    structured.categories.ui.length +
    structured.categories.infrastructure.length +
    structured.categories.performance.length;
  const fixCount = structured.categories.fixes.length;
  const enParts = [];
  const ptParts = [];
  if (featureCount) {
    enParts.push(`${featureCount} feature${featureCount === 1 ? "" : "s"}`);
    ptParts.push(
      `${featureCount} funcionalidade${featureCount === 1 ? "" : "s"}`,
    );
  }
  if (improvementCount) {
    enParts.push(
      `${improvementCount} improvement${improvementCount === 1 ? "" : "s"}`,
    );
    ptParts.push(
      `${improvementCount} melhoria${improvementCount === 1 ? "" : "s"}`,
    );
  }
  if (fixCount) {
    enParts.push(`${fixCount} fix${fixCount === 1 ? "" : "es"}`);
    ptParts.push(`${fixCount} correç${fixCount === 1 ? "ão" : "ões"}`);
  }
  const extrasCount =
    structured.breakingChanges.length +
    structured.migrations.length +
    structured.deprecations.length;
  if (extrasCount) {
    enParts.push(
      `${extrasCount} compatibility or migration note${extrasCount === 1 ? "" : "s"}`,
    );
    ptParts.push(
      `${extrasCount} nota${extrasCount === 1 ? "" : "s"} de compatibilidade ou migração`,
    );
  }
  const typeLabelEn =
    releaseType === "prerelease" ? "pre-release" : "stable release";
  const typeLabelPt =
    releaseType === "prerelease" ? "pré-release" : "release estável";
  if (total === 0 && enParts.length === 0) {
    return {
      en: `This ${typeLabelEn} contains no documented user-facing changes in the selected range.`,
      "pt-BR": `Esta ${typeLabelPt} não contém mudanças voltadas ao usuário documentadas no intervalo selecionado.`,
    };
  }
  if (!enParts.length) {
    return {
      en: `This ${typeLabelEn} includes compatibility and migration notes.`,
      "pt-BR": `Esta ${typeLabelPt} inclui notas de compatibilidade e migração.`,
    };
  }
  return {
    en: `This ${typeLabelEn} includes ${enParts.join(", ")}.`,
    "pt-BR": `Esta ${typeLabelPt} inclui ${ptParts.join(", ")}.`,
  };
}

export function renderReleaseNotesDocument({
  version,
  date,
  releaseType,
  status,
  previousVersion,
  compareUrl,
  githubReleaseUrl,
  knownLimitations,
  structured,
  locale,
}) {
  const isPt = locale === "pt-BR";
  const slug = `release-notes-v${version}`;
  const maturity = releaseType === "prerelease" ? "prerelease" : "stable";
  const description = isPt
    ? `Notas de versão da v${version} — ${releaseType === "prerelease" ? "pré-release" : "release estável"}.`
    : `Release notes for v${version} — ${releaseType === "prerelease" ? "pre-release" : "stable release"}.`;
  const lines = [
    "---",
    `id: ${slug}`,
    `title: "Release Notes — v${version}"`,
    `description: "${description}"`,
    "category: whats-new",
    "order: 1",
    `locale: ${locale}`,
    `slug: ${slug}`,
    `keywords: ["${slug}", "meetstack", "v${version}"]`,
    "audience: organizer, operator, developer",
    `maturity: ${maturity}`,
    `since: ${version}`,
    `lastUpdated: ${date}`,
    `sourcePath: docs/published/${locale}/${slug}.md`,
    "visibility: public",
    `releaseVersion: ${version}`,
    `releaseType: ${releaseType}`,
    "---",
    "",
    `# ${isPt ? "Notas de Versão" : "Release Notes"} — v${version}`,
    "",
    `- **${isPt ? "Versão" : "Version"}:** \`v${version}\``,
    `- **${isPt ? "Data" : "Date"}:** ${date}`,
    `- **${isPt ? "Tipo" : "Type"}:** ${releaseType === "prerelease" ? (isPt ? "pré-release" : "pre-release") : isPt ? "release estável" : "stable release"}`,
  ];
  if (previousVersion) {
    lines.push(
      `- **${isPt ? "Versão anterior" : "Previous version"}:** \`v${previousVersion}\``,
    );
  }
  if (compareUrl) {
    lines.push(
      `- **${isPt ? "Comparação" : "Compare"}:** [v${previousVersion || "0.0.0"}...v${version}](${compareUrl})`,
    );
  }
  if (githubReleaseUrl) {
    lines.push(`- **GitHub Release:** [v${version}](${githubReleaseUrl})`);
  }
  lines.push("", `## ${isPt ? "Visão geral" : "Overview"}`, "");
  const summary = localizedSummary(structured, releaseType);
  lines.push(summary[locale], "");

  if (structured.breakingChanges.length) {
    lines.push(`## ${EXTRA_SECTIONS.breakingChanges.heading[locale]}`, "");
    for (const item of structured.breakingChanges) {
      lines.push(formatExtraItem(item, locale));
    }
    lines.push("");
  }
  for (const category of CATEGORY_DEFINITIONS) {
    const items = structured.categories[category.key];
    if (!items.length) continue;
    lines.push(`## ${category.heading[locale]}`, "");
    for (const item of items) {
      lines.push(formatEntryItem(item, locale));
    }
    lines.push("");
  }
  for (const key of ["migrations", "deprecations"]) {
    const items = structured[key];
    if (!items.length) continue;
    lines.push(`## ${EXTRA_SECTIONS[key].heading[locale]}`, "");
    for (const item of items) {
      lines.push(formatExtraItem(item, locale));
    }
    lines.push("");
  }
  const limitations = structured.knownLimitations || [];
  if (limitations.length) {
    lines.push(`## ${EXTRA_SECTIONS.knownLimitations.heading[locale]}`, "");
    for (const item of limitations) {
      lines.push(formatExtraItem(item, locale));
    }
    lines.push("");
  } else if (
    knownLimitations &&
    knownLimitations[locale] &&
    knownLimitations[locale].length
  ) {
    lines.push(`## ${EXTRA_SECTIONS.knownLimitations.heading[locale]}`, "");
    for (const item of knownLimitations[locale]) lines.push(`- ${item}`);
    lines.push("");
  }
  if (structured.contributorDetails?.length) {
    lines.push(`## ${isPt ? "Contribuidores" : "Contributors"}`, "");
    for (const contributor of structured.contributorDetails) {
      lines.push(formatContributorDetail(contributor, locale));
    }
    lines.push("");
  } else if (structured.contributors.length) {
    lines.push(
      `## ${isPt ? "Contribuidores" : "Contributors"}`,
      "",
      `- ${structured.contributors.join(", ")}`,
      "",
    );
  }
  lines.push(
    `## ${isPt ? "Changelog completo" : "Full Changelog"}`,
    "",
    `- [Changelog](${REPO_URL}/blob/main/${CHANGELOG_PATH})`,
  );
  if (compareUrl) {
    lines.push(
      `- [${isPt ? "Comparar alterações" : "Compare changes"}](${compareUrl})`,
    );
  }
  if (githubReleaseUrl) {
    lines.push(`- [GitHub Release](${githubReleaseUrl})`);
  }
  lines.push("");
  return lines.join("\n");
}

export function renderChangelogSection({
  version,
  date,
  structured,
  previousVersion,
  compareUrl,
}) {
  const lines = [`## [${version}] - ${date}`, ""];
  const hasChanges =
    structured.changeCount > 0 ||
    structured.knownLimitations.length > 0 ||
    structured.migrations.length > 0 ||
    structured.breakingChanges.length > 0 ||
    structured.deprecations.length > 0;
  if (!hasChanges) {
    lines.push(
      "### Changed",
      "",
      "- No documented user-facing changes in the release range.",
      "",
    );
  }
  for (const category of CATEGORY_DEFINITIONS) {
    const items = structured.categories[category.key];
    if (!items.length) continue;
    lines.push(`### ${category.changelog}`, "");
    for (const item of items) {
      lines.push(formatEntryItem(item, "en"));
    }
    lines.push("");
  }
  for (const key of [
    "breakingChanges",
    "migrations",
    "deprecations",
    "knownLimitations",
  ]) {
    const items = structured[key];
    if (!items.length) continue;
    lines.push(`### ${EXTRA_SECTIONS[key].changelog}`, "");
    for (const item of items) {
      lines.push(formatExtraItem(item, "en"));
    }
    lines.push("");
  }
  const links = [
    `[Full release notes](docs/releases/v${version}/release-notes.en.md)`,
  ];
  if (previousVersion && compareUrl) {
    links.push(`[Compare v${previousVersion}...v${version}](${compareUrl})`);
  }
  if (compareUrl) {
    links.push(`[GitHub comparison](${compareUrl})`);
  }
  lines.push(links.join(" · "), "");
  return lines.join("\n");
}

function extractChangelogSectionDate(changelog, version) {
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `^## \\[${escaped}\\] - (\\d{4}-\\d{2}-\\d{2})\\s*$`,
    "m",
  ).exec(changelog);
  return match?.[1] || null;
}

export function updateChangelogContent({
  changelogContent,
  version,
  section,
  allowExisting = false,
  immutableVersions = [],
}) {
  const existingRegex = new RegExp(
    `^## \\[${version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\](?:[^\\n]*)\\n`,
    "m",
  );
  const existing = existingRegex.exec(changelogContent);
  if (existing) {
    const versionImmutable =
      immutableVersions.includes(version) || !allowExisting;
    if (versionImmutable) {
      throw new ReleaseDocsError(
        "PUBLISHED_VERSION_IMMUTABLE",
        `CHANGELOG.md already contains v${version}; historical or published version sections are immutable.`,
      );
    }
    const start = existing.index;
    const afterHeader = start + existing[0].length;
    const rest = changelogContent.slice(afterHeader);
    const nextIdx = rest.search(/^## \[/m);
    const end =
      nextIdx === -1 ? changelogContent.length : afterHeader + nextIdx;
    const before = changelogContent.slice(0, start);
    const after = changelogContent.slice(end);
    return `${before}${section.trimEnd()}${after ? `\n\n${after.replace(/^\n+/, "")}` : "\n"}`;
  }
  const unreleasedRegex = /^## \[Unreleased\][^\n]*\n/m;
  const unreleased = unreleasedRegex.exec(changelogContent);
  if (unreleased) {
    const afterHeader = unreleased.index + unreleased[0].length;
    const rest = changelogContent.slice(afterHeader);
    const nextIdx = rest.search(/^## \[/m);
    const insertAt =
      nextIdx === -1 ? changelogContent.length : afterHeader + nextIdx;
    const before = changelogContent.slice(0, insertAt).replace(/\n+$/, "\n\n");
    const after = changelogContent.slice(insertAt).replace(/^\n+/, "");
    return `${before}${section.trimEnd()}\n\n${after}`;
  }
  const firstRelease = /^## \[/m.exec(changelogContent);
  if (firstRelease) {
    const before = changelogContent
      .slice(0, firstRelease.index)
      .replace(/\n+$/, "\n\n");
    const after = changelogContent.slice(firstRelease.index);
    return `${before}${section.trimEnd()}\n\n${after}`;
  }
  return `${changelogContent.replace(/\n+$/, "\n\n")}${section.trimEnd()}\n`;
}

export function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

export function sha256File(filePath) {
  return sha256(fs.readFileSync(filePath));
}

export function statusLabelPt(status) {
  if (status === "published") return "Publicado";
  if (status === "candidate")
    return "Candidato homologado (publicação pendente)";
  if (status === "prepared") return "Em preparação (publicação pendente)";
  if (status === "changelog-only") return "Somente changelog";
  return status;
}

export function statusLabelEn(status) {
  if (status === "published") return "Published";
  if (status === "candidate")
    return "Homologated candidate (publication pending)";
  if (status === "prepared") return "Prepared (publication pending)";
  if (status === "changelog-only") return "Changelog only";
  return status;
}

export function renderReadmeVersionBlock(entry, locale) {
  if (!entry) {
    return locale === "pt-BR"
      ? '<p><strong>Versão atual:</strong> consulte o <a href="CHANGELOG.md">Changelog</a>.</p>'
      : '<p><strong>Current version:</strong> see the <a href="CHANGELOG.md">Changelog</a>.</p>';
  }
  const isPt = locale === "pt-BR";
  const version = `v${entry.version}`;
  const statusText = isPt
    ? statusLabelPt(entry.status)
    : statusLabelEn(entry.status);
  const notesPath =
    entry.documents?.[locale]?.published ||
    `docs/published/${locale}/release-notes-v${entry.version}.md`;
  if (isPt) {
    return `<p><strong>Versão atual:</strong> <a href="${notesPath}"><code>${version}</code></a> — ${statusText}. Consulte o <a href="CHANGELOG.md">Changelog</a> e o <a href="docs/releases/README.md">histórico de releases</a>.</p>`;
  }
  return `<p><strong>Current version:</strong> <a href="${notesPath}"><code>${version}</code></a> — ${statusText}. See the <a href="CHANGELOG.md">Changelog</a> and <a href="docs/releases/README.md">release history</a>.</p>`;
}

export function updateReadmeVersionBlock(content, entry, locale) {
  const block = `${README_VERSION_START}\n${renderReadmeVersionBlock(entry, locale)}\n${README_VERSION_END}`;
  const regex = new RegExp(
    `${README_VERSION_START}[\\s\\S]*?${README_VERSION_END}`,
    "m",
  );
  if (!regex.test(content)) {
    throw new ReleaseDocsError(
      "README_MARKERS_MISSING",
      `README current-release markers are missing for ${locale}.`,
    );
  }
  return content.replace(regex, block);
}

function semverSortDescending(a, b) {
  try {
    return compareSemver(b, a);
  } catch {
    return 0;
  }
}

export function renderReleaseIndexTable(manifest) {
  const rows = [
    "| Versão | Estado | Data | Documentação |",
    "| :----- | :----- | :--- | :----------- |",
  ];
  const releases = [...(manifest.releases || [])].sort((a, b) =>
    semverSortDescending(a.version, b.version),
  );
  for (const entry of releases) {
    const status =
      entry.status === "changelog-only"
        ? "changelog-only"
        : entry.status || "prepared";
    const label =
      status === "published"
        ? "Publicado"
        : status === "candidate"
          ? "Candidato homologado — não publicado"
          : status === "prepared"
            ? "Em preparação — não publicado"
            : "Changelog";
    const docs = [];
    const ptDoc = entry.documents?.["pt-BR"];
    const enDoc = entry.documents?.["en"];
    const relativeLink = (docPath) => {
      if (!docPath) return null;
      if (docPath.startsWith("docs/releases/")) {
        return docPath.slice("docs/releases/".length);
      }
      if (docPath.startsWith("docs/published/")) {
        return `../published/${docPath.slice("docs/published/".length)}`;
      }
      return docPath;
    };
    const ptLink = relativeLink(ptDoc?.canonical || ptDoc?.published);
    const enLink = relativeLink(enDoc?.canonical || enDoc?.published);
    if (ptLink) docs.push(`[PT-BR](${ptLink})`);
    if (enLink) docs.push(`[EN](${enLink})`);
    const compareLink = entry.compareUrl
      ? `[Comparar](${entry.compareUrl})`
      : "";
    docs.push(`[Changelog](../../${CHANGELOG_PATH})`);
    if (entry.githubReleaseUrl && entry.status === "published") {
      docs.push(`[GitHub Release](${entry.githubReleaseUrl})`);
    }
    rows.push(
      `| \`v${entry.version}\` | ${label} | ${entry.date} | ${docs.filter(Boolean).join(" · ")} |`,
    );
  }
  return rows.join("\n");
}

export function updateReleaseIndexContent(readmeContent, manifest) {
  const start = readmeContent.indexOf(RELEASE_INDEX_START);
  const end = readmeContent.indexOf(RELEASE_INDEX_END);
  if (start === -1 || end === -1 || end < start) {
    throw new ReleaseDocsError(
      "RELEASE_INDEX_MARKERS_MISSING",
      "docs/releases/README.md is missing release-index markers.",
    );
  }
  const table = renderReleaseIndexTable(manifest);
  return `${readmeContent.slice(0, start)}${RELEASE_INDEX_START}\n${table}\n${RELEASE_INDEX_END}${readmeContent.slice(end + RELEASE_INDEX_END.length)}`;
}

export function loadManifest(root) {
  const filePath = path.join(root, MANIFEST_PATH);
  if (!fs.existsSync(filePath)) {
    return {
      schemaVersion: MANIFEST_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      releases: [],
    };
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!Array.isArray(parsed.releases)) {
    throw new ReleaseDocsError(
      "INVALID_MANIFEST",
      "Release manifest must contain a releases array.",
    );
  }
  return parsed;
}

function writeFileEnsured(root, relativePath, content) {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
}

function readTextIfExists(root, relativePath) {
  const target = path.join(root, relativePath);
  return fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
}

function findPreviousRelease({ root, version, fixture }) {
  if (fixture) {
    return {
      previousVersion: fixture.previousVersion || null,
      previousTag: fixture.previousTag || null,
      baseRevision: fixture.baseRevision || null,
    };
  }
  let tags = [];
  try {
    tags = execFileSync("git", ["tag", "--merged", "HEAD", "--list", "v*"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    tags = [];
  }
  const target = validateTargetVersion(version, "prerelease");
  const validTags = tags
    .map((tag) => ({ tag, parsed: parseSemver(tag) }))
    .filter(
      ({ parsed }) =>
        parsed && compareSemver(parsed.version, target.version) < 0,
    );
  const stableTarget = !target.isPrerelease;
  const candidates = stableTarget
    ? validTags.filter(({ parsed }) => !parsed.isPrerelease)
    : validTags;
  candidates.sort((a, b) => compareSemver(b.parsed.version, a.parsed.version));
  const selected = candidates[0] || null;
  let baseRevision = null;
  try {
    baseRevision = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
  } catch {
    baseRevision = null;
  }
  return {
    previousVersion: selected ? selected.parsed.version : null,
    previousTag: selected ? selected.tag : null,
    baseRevision,
  };
}

function collectCommitsFromGit(root, previousTag) {
  const range = previousTag ? `${previousTag}..HEAD` : "HEAD";
  let output = "";
  try {
    output = execFileSync(
      "git",
      ["log", "--no-merges", range, "--format=%H%x1f%s%x1f%b%x1f%an%x1e"],
      { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
    );
  } catch (error) {
    throw new ReleaseDocsError(
      "GIT_LOG_FAILED",
      `Unable to read git commits: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return output
    .split("\x1e")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [sha, subject, body, author] = chunk.split("\x1f");
      return { sha, subject, body, author };
    });
}

function collectPullRequestsFromGithub(root) {
  if (!fs.existsSync(path.join(root, ".git"))) return [];
  try {
    const output = execFileSync(
      "gh",
      [
        "pr",
        "list",
        "--state",
        "merged",
        "--limit",
        "100",
        "--json",
        "number,title,body,labels,mergedAt,mergeCommit,url",
      ],
      { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
    );
    return JSON.parse(output || "[]");
  } catch (error) {
    throw new ReleaseDocsError(
      "GITHUB_PR_LOOKUP_FAILED",
      `Unable to read merged pull requests via gh CLI: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function buildDocumentsForEntry({ version, files }) {
  const documents = {};
  for (const locale of LOCALES) {
    const canonicalPath = `docs/releases/v${version}/release-notes.${locale}.md`;
    const publishedPath = `docs/published/${locale}/release-notes-v${version}.md`;
    documents[locale] = {
      canonical: canonicalPath,
      published: publishedPath,
      canonicalChecksum: sha256(files[canonicalPath]),
      checksum: sha256(files[publishedPath]),
    };
  }
  return documents;
}

/**
 * Pure-ish generator that computes all file changes in memory.
 * @param {{
 *   root: string,
 *   version: string,
 *   releaseType?: "stable" | "prerelease",
 *   date?: string,
 *   fixture?: any,
 *   useGithub?: boolean,
 *   dryRun?: boolean,
 *   allowUpdateStatuses?: string[],
 *   generatorVersion?: string,
 * }} options
 */
export function planReleaseDocs({
  root,
  version,
  releaseType = "stable",
  date: explicitDate = "",
  fixture = null,
  prPlan = null,
  useGithub = false,
  generatorVersion = GENERATOR_VERSION,
}) {
  validateTargetVersion(version, releaseType);
  if (fixture?.version && fixture.version !== version) {
    throw new ReleaseDocsError(
      "FIXTURE_VERSION_MISMATCH",
      `Fixture version ${fixture.version} differs from requested version ${version}.`,
    );
  }
  if (prPlan?.version && prPlan.version !== version) {
    throw new ReleaseDocsError(
      "PR_PLAN_VERSION_MISMATCH",
      `PR plan version ${prPlan.version} differs from requested version ${version}.`,
    );
  }
  const manifest = loadManifest(root);
  const existingEntry =
    manifest.releases.find((entry) => entry.version === version) || null;
  if (!fixture && !prPlan) {
    try {
      execFileSync("git", ["rev-parse", "--verify", `refs/tags/v${version}`], {
        cwd: root,
        stdio: "ignore",
      });
      throw new ReleaseDocsError(
        "TAG_ALREADY_EXISTS",
        `Tag v${version} already exists; published releases are immutable.`,
      );
    } catch (error) {
      if (error instanceof ReleaseDocsError) throw error;
      // Tag does not exist — expected for a new release preparation.
    }
  }
  if (existingEntry) {
    if (existingEntry.status !== "prepared") {
      throw new ReleaseDocsError(
        "RELEASE_DOCS_IMMUTABLE",
        `Release v${version} is ${existingEntry.status}; only prepared releases can be regenerated.`,
      );
    }
  }
  const changelogPath = path.join(root, CHANGELOG_PATH);
  const changelogContent = fs.existsSync(changelogPath)
    ? fs.readFileSync(changelogPath, "utf8")
    : "# Changelog\n";
  const existingChangelogDate = extractChangelogSectionDate(
    changelogContent,
    version,
  );
  const date =
    explicitDate ||
    prPlan?.date ||
    fixture?.date ||
    existingEntry?.date ||
    existingChangelogDate ||
    new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    throw new ReleaseDocsError(
      "INVALID_DATE",
      `Release date "${date}" must use YYYY-MM-DD.`,
    );
  }
  const previous = prPlan
    ? {
        previousVersion: prPlan.previousVersion || null,
        previousTag:
          prPlan.previousTag ||
          (prPlan.previousVersion ? `v${prPlan.previousVersion}` : null),
        baseRevision: prPlan.integratedSha || null,
      }
    : fixture
      ? {
          previousVersion: fixture.previousVersion || null,
          previousTag: fixture.previousTag || null,
          baseRevision: fixture.baseRevision || null,
        }
      : findPreviousRelease({ root, version, fixture: null });
  if (previous.previousVersion) {
    const prevParsed = parseSemver(previous.previousVersion);
    if (!prevParsed) {
      throw new ReleaseDocsError(
        "INVALID_PREVIOUS_VERSION",
        `Previous version ${previous.previousVersion} is not valid SemVer.`,
      );
    }
    if (compareSemver(version, previous.previousVersion) <= 0) {
      throw new ReleaseDocsError(
        "NON_INCREMENTAL_VERSION",
        `Version ${version} must be greater than previous version ${previous.previousVersion}.`,
      );
    }
  }
  const commits =
    prPlan?.commits ||
    fixture?.commits ||
    (fixture ? [] : collectCommitsFromGit(root, previous.previousTag));
  const pullRequests =
    prPlan?.pullRequests ||
    fixture?.pullRequests ||
    (fixture ? [] : useGithub ? collectPullRequestsFromGithub(root) : []);
  const structured = buildStructuredChanges({
    commits,
    pullRequests,
    fixtureLimitations:
      prPlan?.knownLimitations || fixture?.knownLimitations || null,
    bilingualFallback: Boolean(prPlan),
    contributorDetails: prPlan?.contributorDetails || null,
  });
  // Allow fixture to provide fully localized extras when needed.
  if (fixture?.migrations && Array.isArray(fixture.migrations)) {
    for (const item of fixture.migrations) {
      structured.migrations.push({
        id: item.id || `fixture-migration-${structured.migrations.length + 1}`,
        en: item.en || item["pt-BR"] || "",
        "pt-BR": item["pt-BR"] || null,
        prNumber: item.prNumber ?? null,
        prUrl: item.prUrl ?? null,
      });
    }
  }
  if (fixture?.breakingChanges && Array.isArray(fixture.breakingChanges)) {
    for (const item of fixture.breakingChanges) {
      structured.breakingChanges.push({
        id:
          item.id ||
          `fixture-breaking-${structured.breakingChanges.length + 1}`,
        en: item.en || item["pt-BR"] || "",
        "pt-BR": item["pt-BR"] || null,
        prNumber: item.prNumber ?? null,
        prUrl: item.prUrl ?? null,
      });
    }
  }
  if (fixture?.deprecations && Array.isArray(fixture.deprecations)) {
    for (const item of fixture.deprecations) {
      structured.deprecations.push({
        id:
          item.id ||
          `fixture-deprecation-${structured.deprecations.length + 1}`,
        en: item.en || item["pt-BR"] || "",
        "pt-BR": item["pt-BR"] || null,
        prNumber: item.prNumber ?? null,
        prUrl: item.prUrl ?? null,
      });
    }
  }
  if (fixture?.contributors && Array.isArray(fixture.contributors)) {
    structured.contributors = [
      ...new Set([...structured.contributors, ...fixture.contributors]),
    ].sort((a, b) => a.localeCompare(b, "en"));
  }
  const previousTag =
    previous.previousTag ||
    (previous.previousVersion ? `v${previous.previousVersion}` : null);
  const compareUrl =
    previous.previousVersion && previousTag
      ? `${REPO_URL}/compare/${previousTag}...v${version}`
      : null;
  const githubReleaseUrl = `${REPO_URL}/releases/tag/v${version}`;
  const status = prPlan?.status || "prepared";
  const knownLimitations = {
    "pt-BR": structured.knownLimitations
      .map((item) => item["pt-BR"])
      .filter(Boolean),
    en: structured.knownLimitations.map((item) => item.en).filter(Boolean),
  };
  const releaseNotesFiles = {};
  for (const locale of LOCALES) {
    const content = renderReleaseNotesDocument({
      version,
      date,
      releaseType,
      status,
      previousVersion: previous.previousVersion,
      compareUrl,
      githubReleaseUrl,
      knownLimitations,
      structured,
      locale,
    });
    const canonical = `docs/releases/v${version}/release-notes.${locale}.md`;
    const published = `docs/published/${locale}/release-notes-v${version}.md`;
    releaseNotesFiles[canonical] = content;
    releaseNotesFiles[published] = content;
  }
  const documents = buildDocumentsForEntry({
    version,
    files: releaseNotesFiles,
  });
  const entry = {
    version,
    previousVersion: previous.previousVersion,
    releaseType,
    isPrerelease: releaseType === "prerelease",
    status,
    date,
    sourceRevision: previous.baseRevision || "unreleased",
    generatedAt: existingEntry?.generatedAt || `${date}T00:00:00.000Z`,
    compareUrl,
    githubReleaseUrl,
    availableLanguages: LOCALES,
    documents,
    knownLimitations,
    translationPending: structured.translationPending,
    changeCount: structured.changeCount,
    notesStatus: "versioned",
  };
  if (prPlan?.integratedSha) {
    entry.integratedSha = prPlan.integratedSha;
    entry.pullRequests = (prPlan.pullRequests || []).map((pr) => ({
      number: pr.number,
      mergedSha: pr.mergeCommit || prPlan.integratedSha,
      impact: pr.impact || "none",
      contributors: (pr.contributorLogins || []).filter(Boolean),
    }));
  }
  const nextManifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    generatorVersion,
    releases: [
      ...manifest.releases.filter((item) => item.version !== version),
      entry,
    ].sort((a, b) => semverSortDescending(a.version, b.version)),
  };
  const changelogSection = renderChangelogSection({
    version,
    date,
    structured,
    previousVersion: previous.previousVersion,
    compareUrl,
  });
  const immutableVersions = manifest.releases
    .filter((item) => item.version !== version)
    .map((item) => item.version);
  const nextChangelog = updateChangelogContent({
    changelogContent,
    version,
    section: changelogSection,
    allowExisting: true,
    immutableVersions,
  });
  const releaseIndexPath = path.join(root, RELEASE_INDEX_PATH);
  const releaseIndexContent = fs.existsSync(releaseIndexPath)
    ? fs.readFileSync(releaseIndexPath, "utf8")
    : "# MeetStack Releases\n\n## Estado atual\n\n<!-- release-index:start -->\n<!-- release-index:end -->\n";
  const nextReleaseIndex = updateReleaseIndexContent(
    releaseIndexContent,
    nextManifest,
  );
  const readmeEnPath = path.join(root, "README.md");
  const readmePtPath = path.join(root, "README.pt-BR.md");
  const nextReadmeEn = updateReadmeVersionBlock(
    fs.readFileSync(readmeEnPath, "utf8"),
    entry,
    "en",
  );
  const nextReadmePt = updateReadmeVersionBlock(
    fs.readFileSync(readmePtPath, "utf8"),
    entry,
    "pt-BR",
  );
  const packageFiles = {};
  const rootPackage = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const previousRootVersion =
    packageFiles[`package.json`]?.version || rootPackage.version;
  const updatedPackage = { ...rootPackage, version };
  packageFiles["package.json"] = JSON.stringify(updatedPackage, null, 2) + "\n";
  for (const appPkgPath of ["apps/api/package.json", "apps/web/package.json"]) {
    const absolute = path.join(root, appPkgPath);
    if (!fs.existsSync(absolute)) continue;
    const parsed = JSON.parse(fs.readFileSync(absolute, "utf8"));
    if (
      parsed.version === previousRootVersion ||
      parsed.version === existingEntry?.version ||
      packageVersionMatchesCurrent(parsed.version, rootPackage.version)
    ) {
      packageFiles[appPkgPath] =
        JSON.stringify({ ...parsed, version }, null, 2) + "\n";
    }
  }
  const files = {
    ...releaseNotesFiles,
    [MANIFEST_PATH]: JSON.stringify(nextManifest, null, 2) + "\n",
    [CHANGELOG_PATH]: nextChangelog,
    [RELEASE_INDEX_PATH]: nextReleaseIndex,
    "README.md": nextReadmeEn,
    "README.pt-BR.md": nextReadmePt,
    ...packageFiles,
  };
  if (prPlan?.state) {
    files[RELEASE_STATE_PATH] = JSON.stringify(prPlan.state, null, 2) + "\n";
  }
  if (prPlan?.integratedSha) {
    files[`docs/releases/v${version}/release-metadata.json`] =
      JSON.stringify(
        {
          schemaVersion: "1.0.0",
          version,
          tag: `v${version}`,
          integratedSha: prPlan.integratedSha,
          publishedCodeSha: prPlan.integratedSha,
          metadataCommit:
            "release-sync branch (generated from the published tag SHA)",
          previousVersion: previous.previousVersion,
          releaseType,
          generatedAt: entry.generatedAt,
          pullRequests: entry.pullRequests || [],
        },
        null,
        2,
      ) + "\n";
  }
  return {
    version,
    releaseType,
    status,
    date,
    entry,
    structured,
    manifest: nextManifest,
    files,
    summary: {
      version,
      previousVersion: previous.previousVersion,
      releaseType,
      date,
      status,
      changeCount: structured.changeCount,
      translationPending: structured.translationPending.length,
      files: Object.keys(files).sort(),
      compareUrl,
      githubReleaseUrl,
    },
  };
}

function packageVersionMatchesCurrent(candidate, current) {
  return candidate === current;
}

export function writePlannedFiles(root, plan, { dryRun = false } = {}) {
  const changed = [];
  for (const [relativePath, content] of Object.entries(plan.files)) {
    const absolute = path.join(root, relativePath);
    const existing = fs.existsSync(absolute)
      ? fs.readFileSync(absolute, "utf8")
      : null;
    if (existing !== content) {
      if (!dryRun) writeFileEnsured(root, relativePath, content);
      changed.push(relativePath);
    }
  }
  return changed;
}

function parseArgs(argv) {
  const args = {
    root: process.cwd(),
    version: "",
    releaseType: "stable",
    date: "",
    fixture: "",
    dryRun: false,
    useGithub: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--") continue;
    else if (token === "--version") args.version = argv[++index] || "";
    else if (token === "--release-type") args.releaseType = argv[++index] || "";
    else if (token === "--date") args.date = argv[++index] || "";
    else if (token === "--fixture") args.fixture = argv[++index] || "";
    else if (token === "--root") args.root = path.resolve(argv[++index] || ".");
    else if (token === "--dry-run" || token === "--check") args.dryRun = true;
    else if (token === "--use-github") args.useGithub = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/release/generate-release-docs.mjs --version <X.Y.Z[-pre]> [--release-type stable|prerelease] [--date YYYY-MM-DD] [--fixture file] [--dry-run] [--use-github] [--root dir]",
      );
      process.exit(0);
    } else {
      throw new ReleaseDocsError(
        "UNKNOWN_ARGUMENT",
        `Unknown argument: ${token}`,
      );
    }
  }
  return args;
}

export function generateReleaseDocs(options) {
  const fixture = options.fixturePath
    ? JSON.parse(fs.readFileSync(options.fixturePath, "utf8"))
    : options.fixture || null;
  const version = options.version || fixture?.version || "";
  if (!version) {
    throw new ReleaseDocsError(
      "VERSION_REQUIRED",
      "--version is required (or provide fixture.version).",
    );
  }
  const plan = planReleaseDocs({
    root: options.root,
    version,
    releaseType: options.releaseType || fixture?.releaseType || "stable",
    date: options.date || "",
    fixture,
    prPlan: options.prPlan || null,
    useGithub: Boolean(options.useGithub),
  });
  const changedFiles = writePlannedFiles(options.root, plan, {
    dryRun: Boolean(options.dryRun),
  });
  return { ...plan, changedFiles };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = generateReleaseDocs({
      ...options,
      fixturePath: options.fixture,
    });
    const summary = {
      dryRun: Boolean(options.dryRun),
      version: result.version,
      releaseType: result.releaseType,
      date: result.date,
      status: result.status,
      previousVersion: result.entry.previousVersion,
      changeCount: result.summary.changeCount,
      translationPending: result.summary.translationPending,
      files: result.summary.files,
      changedFiles: result.changedFiles,
      compareUrl: result.summary.compareUrl,
      githubReleaseUrl: result.summary.githubReleaseUrl,
    };
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    const code = error instanceof ReleaseDocsError ? error.code : "ERROR";
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[release-docs:${code}] ${message}`);
    process.exit(1);
  }
}
