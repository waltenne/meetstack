#!/usr/bin/env node
import {
  classifyCommits,
  evaluateReleasePublicationGate,
  nextVersionFromImpact,
  sanitizeUntrustedText,
} from "./commit-policy.mjs";
import { compareSemver, parseSemver } from "../release-semver.mjs";

export class ReleaseLifecycleError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ReleaseLifecycleError";
    this.code = code;
  }
}

export const RELEASE_MARKER_PREFIX = "<!-- meetstack-release-state:";
export const RELEASE_MARKER_SUFFIX = "-->";

export function createReleaseMarker(state) {
  const payload = {
    schemaVersion: "1.0.0",
    version: state.version,
    integratedSha: state.integratedSha,
    pullRequests: (state.pullRequests || []).map((pr) => ({
      number: pr.number,
      mergedSha: pr.integratedSha || pr.mergedSha || null,
      impact: pr.impact || "none",
    })),
  };
  const serialized = JSON.stringify(payload)
    .split(RELEASE_MARKER_SUFFIX)
    .join("");
  return `${RELEASE_MARKER_PREFIX} ${serialized} ${RELEASE_MARKER_SUFFIX}`;
}

export function parseReleaseMarker(body) {
  const text = String(body || "");
  const start = text.indexOf(RELEASE_MARKER_PREFIX);
  if (start === -1) return null;
  const end = text.indexOf(RELEASE_MARKER_SUFFIX, start);
  if (end === -1) return null;
  try {
    return JSON.parse(
      text.slice(start + RELEASE_MARKER_PREFIX.length, end).trim(),
    );
  } catch {
    return null;
  }
}

export class GitHubApiError extends ReleaseLifecycleError {
  constructor(code, message, status = 0) {
    super(code, message);
    this.status = status;
  }
}

export function createGitHubClient({
  token = "",
  owner,
  repo,
  apiUrl = process.env.GITHUB_API_URL || "https://api.github.com",
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxRetries = 3,
  retryDelayMs = 1000,
} = {}) {
  if (!owner || !repo) {
    throw new GitHubApiError(
      "REPOSITORY_REQUIRED",
      "GitHub client requires owner and repo.",
    );
  }
  const base = apiUrl.replace(/\/$/, "");

  async function request(method, endpoint, options = {}) {
    const {
      query = {},
      body = undefined,
      allow404 = false,
      rawResponse = false,
    } = options;
    const url = new URL(`${base}${endpoint}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
    const headers = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "meetstack-release-automation",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      let response;
      try {
        response = await fetchImpl(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (error) {
        lastError = new GitHubApiError(
          "GITHUB_NETWORK_ERROR",
          `GitHub API request failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        if (attempt < maxRetries) {
          await sleep(retryDelayMs * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      if (response.status === 404 && allow404) {
        return { status: 404, data: null, headers: response.headers };
      }

      const remaining = response.headers?.get?.("x-ratelimit-remaining");
      const retryAfterHeader = response.headers?.get?.("retry-after");
      const retryable =
        response.status === 429 ||
        response.status >= 500 ||
        (response.status === 403 &&
          (remaining === "0" || Boolean(retryAfterHeader)));
      if (retryable && attempt < maxRetries) {
        const retryAfter = Number(response.headers?.get?.("retry-after") || 0);
        const reset = Number(response.headers?.get?.("x-ratelimit-reset") || 0);
        const waitMs = retryAfter
          ? retryAfter * 1000
          : reset
            ? Math.max(0, reset * 1000 - Date.now())
            : retryDelayMs * (attempt + 1);
        await sleep(Math.min(waitMs, 60_000));
        continue;
      }

      let data = null;
      const text = await response.text();
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      if (!response.ok) {
        const message =
          typeof data === "object" && data?.message
            ? data.message
            : `GitHub API returned HTTP ${response.status}`;
        throw new GitHubApiError(
          response.status === 404 ? "GITHUB_NOT_FOUND" : "GITHUB_API_ERROR",
          `${method} ${url.pathname}: ${message}`,
          response.status,
        );
      }
      if (rawResponse) {
        return { status: response.status, data, headers: response.headers };
      }
      return data;
    }
    throw lastError;
  }

  return { request, owner, repo };
}

export async function fetchAllPages(
  client,
  endpoint,
  {
    query = {},
    perPage = 100,
    maxPages = 50,
    stopWhen = null,
    label = endpoint,
  } = {},
) {
  const results = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = await client.request("GET", endpoint, {
      query: { ...query, per_page: perPage, page },
    });
    if (!Array.isArray(data)) {
      throw new GitHubApiError(
        "GITHUB_UNEXPECTED_RESPONSE",
        `${label}: expected an array response.`,
      );
    }
    results.push(...data);
    if (data.length < perPage) return results;
    if (stopWhen && results.some(stopWhen)) return results;
  }
  throw new GitHubApiError(
    "GITHUB_PAGINATION_LIMIT",
    `${label}: pagination exceeded ${maxPages} pages (${maxPages * perPage} items). Refusing to classify a truncated list.`,
  );
}

export async function fetchPullRequestCommits(
  client,
  pullNumber,
  { perPage = 100, maxPages = 30, expectedCount = null } = {},
) {
  if (!Number.isInteger(Number(pullNumber)) || Number(pullNumber) <= 0) {
    throw new ReleaseLifecycleError(
      "INVALID_PULL_REQUEST_NUMBER",
      `Invalid pull request number: ${pullNumber}`,
    );
  }
  const endpoint = `/repos/${client.owner}/${client.repo}/pulls/${pullNumber}/commits`;
  const commits = await fetchAllPages(client, endpoint, {
    perPage,
    maxPages,
    label: `PR #${pullNumber} commits`,
  });
  if (
    Number.isInteger(expectedCount) &&
    expectedCount > 0 &&
    commits.length < expectedCount
  ) {
    throw new GitHubApiError(
      "PULL_REQUEST_COMMITS_TRUNCATED",
      `PR #${pullNumber} reports ${expectedCount} commits but the API returned ${commits.length}. GitHub caps PR commit listings; refusing to classify an incomplete PR.`,
    );
  }
  return commits;
}

export async function fetchMergedPullRequests(
  client,
  { base = "main", perPage = 100, maxPages = 50 } = {},
) {
  const pulls = await fetchAllPages(
    client,
    `/repos/${client.owner}/${client.repo}/pulls`,
    {
      query: { state: "closed", base, sort: "updated", direction: "desc" },
      perPage,
      maxPages,
      label: "merged pull requests",
    },
  );
  return pulls
    .filter(
      (pr) =>
        pr &&
        pr.merged_at &&
        (pr.base?.ref || base) === base &&
        pr.state === "closed",
    )
    .sort((a, b) => {
      const byDate = String(a.merged_at).localeCompare(String(b.merged_at));
      return byDate !== 0 ? byDate : Number(a.number) - Number(b.number);
    });
}

export async function fetchReleases(client, options = {}) {
  return fetchAllPages(
    client,
    `/repos/${client.owner}/${client.repo}/releases`,
    { ...options, label: "releases" },
  );
}

export async function fetchTags(client, options = {}) {
  const tags = await fetchAllPages(
    client,
    `/repos/${client.owner}/${client.repo}/tags`,
    { ...options, label: "tags" },
  );
  return tags.map((tag) => ({
    name: tag.name,
    sha: tag.commit?.sha || tag.sha,
  }));
}

function stableTagEntries(tags = []) {
  return tags
    .map((tag) => {
      const name = typeof tag === "string" ? tag : tag.name;
      const sha = typeof tag === "string" ? null : tag.sha || null;
      const parsed = parseSemver(name);
      return parsed && !parsed.isPrerelease
        ? { name, sha, version: parsed.version, parsed }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => compareSemver(b.version, a.version));
}

function publishedStableReleases(releases = []) {
  return releases
    .filter((release) => release && !release.draft && !release.prerelease)
    .map((release) => {
      const parsed = parseSemver(release.tag_name || release.tagName || "");
      return parsed && !parsed.isPrerelease
        ? {
            tag: release.tag_name || release.tagName,
            version: parsed.version,
            publishedAt: release.published_at || release.publishedAt || null,
            targetCommitish:
              release.target_commitish || release.targetCommitish || null,
            body: release.body || "",
            url: release.html_url || release.url || null,
            raw: release,
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => compareSemver(b.version, a.version));
}

export function determineStableBaseline({
  tags = [],
  releases = [],
  packageVersion = null,
} = {}) {
  const stableTags = stableTagEntries(tags);
  const published = publishedStableReleases(releases);
  const latestPublished = published[0] || null;
  const publishedTags = new Set(published.map((item) => item.tag));
  const orphanTags = stableTags.filter((tag) => !publishedTags.has(tag.name));
  const latestStableTag = stableTags[0] || null;
  let baselineVersion = latestStableTag?.version || null;
  let baselineTag = latestStableTag?.name || null;
  let baselineSha = latestStableTag?.sha || null;
  let baselineSource = baselineTag ? "stable-tag" : "none";

  if (!baselineVersion && latestPublished) {
    baselineVersion = latestPublished.version;
    baselineTag = latestPublished.tag;
    baselineSha = latestPublished.targetCommitish;
    baselineSource = "published-release";
  }
  if (!baselineVersion && packageVersion) {
    const parsed = parseSemver(packageVersion);
    if (parsed && !parsed.isPrerelease) {
      baselineVersion = parsed.version;
      baselineSource = "package-json";
    }
  }
  // Ancestry for already-processed PRs must only use a stable tag that is
  // actually backed by a published GitHub Release. An orphan tag must not
  // mask its own PR as processed before its release is recovered.
  let publishedBaselineSha = null;
  if (latestPublished) {
    const matchingTag = stableTags.find(
      (tag) => tag.name === latestPublished.tag,
    );
    publishedBaselineSha =
      matchingTag?.sha || latestPublished.targetCommitish || null;
  }
  const planningBaseVersion =
    latestPublished?.version || baselineVersion || null;
  return {
    baselineVersion,
    baselineTag,
    baselineSha,
    publishedBaselineSha,
    planningBaseVersion,
    baselineSource,
    latestPublished,
    latestStableTag,
    orphanTags,
    stableTags,
    publishedReleases: published,
  };
}

export function collectProcessedPullRequests({
  releases = [],
  manifest = null,
  state = null,
} = {}) {
  const processed = new Map();
  const add = (record) => {
    if (!record || record.number === undefined || record.number === null)
      return;
    const number = Number(record.number);
    const integratedSha = record.integratedSha || record.mergedSha || null;
    const key = `${number}:${integratedSha || ""}`;
    processed.set(key, {
      number,
      integratedSha,
      impact: record.impact || "none",
      releaseVersion: record.releaseVersion || null,
      decision: record.decision || null,
      source: record.source || "unknown",
    });
  };
  if (Array.isArray(state?.processedPullRequests)) {
    for (const item of state.processedPullRequests) {
      add({ ...item, source: "release-state" });
    }
  }
  for (const entry of manifest?.releases || []) {
    for (const pr of entry.pullRequests || []) {
      if (typeof pr === "number") {
        add({
          number: pr,
          integratedSha: entry.integratedSha || entry.sourceRevision || null,
          releaseVersion: entry.version,
          decision: "released",
          source: "release-manifest",
        });
      } else {
        add({
          ...pr,
          releaseVersion: entry.version,
          decision: pr.decision || "released",
          source: "release-manifest",
        });
      }
    }
  }
  for (const release of releases || []) {
    const marker = parseReleaseMarker(release?.body);
    if (!marker) continue;
    for (const pr of marker.pullRequests || []) {
      add({
        ...pr,
        integratedSha: pr.mergedSha || marker.integratedSha || null,
        releaseVersion: marker.version || null,
        decision: pr.impact === "none" ? "no-release" : "released",
        source: "github-release-marker",
      });
    }
  }
  return [...processed.values()];
}

export function isPullRequestProcessed(
  pr,
  processedPullRequests = [],
  isAncestor = null,
  baselineSha = null,
) {
  const number = Number(pr.number);
  const integratedSha = pr.integratedSha || pr.mergeCommitSha || null;
  for (const record of processedPullRequests) {
    if (Number(record.number) !== number) continue;
    if (
      !record.integratedSha ||
      !integratedSha ||
      record.integratedSha === integratedSha
    ) {
      return true;
    }
  }
  if (integratedSha && baselineSha && typeof isAncestor === "function") {
    if (isAncestor(integratedSha, baselineSha)) return true;
  }
  return false;
}

export function resolveIntegratedSha({
  pullRequest,
  timelineEvents = [],
  findCommitByPullRequest = null,
  isAncestor = null,
} = {}) {
  const candidates = [];
  if (pullRequest?.merge_commit_sha)
    candidates.push(pullRequest.merge_commit_sha);
  for (const event of timelineEvents || []) {
    const eventName = event?.event || event?.type;
    if (eventName === "merged" && (event.commit_id || event.commitId)) {
      candidates.push(event.commit_id || event.commitId);
    }
  }
  if (typeof findCommitByPullRequest === "function") {
    const found = findCommitByPullRequest(pullRequest?.number);
    if (found) candidates.push(found);
  }
  const unique = [...new Set(candidates.filter(Boolean))];
  const eligible =
    typeof isAncestor === "function"
      ? unique.filter((sha) => isAncestor(sha))
      : unique;
  if (!eligible.length) {
    throw new ReleaseLifecycleError(
      "INTEGRATED_SHA_NOT_FOUND",
      `Unable to resolve the commit integrated on main for PR #${pullRequest?.number}.`,
    );
  }
  return eligible[0];
}

export function normalizePullRequest(pullRequest) {
  const author = pullRequest?.user || pullRequest?.author;
  const authorLogin =
    typeof author === "string"
      ? author
      : author?.login || pullRequest?.authorLogin || "";
  return {
    number: Number(pullRequest.number),
    title: sanitizeUntrustedText(pullRequest.title, 300),
    body: String(pullRequest.body || "").slice(0, 40_000),
    url: pullRequest.html_url || pullRequest.url || null,
    labels: (pullRequest.labels || [])
      .map((label) => (typeof label === "string" ? label : label?.name || ""))
      .filter(Boolean),
    baseRef: pullRequest.base?.ref || pullRequest.baseRefName || "main",
    headRef: pullRequest.head?.ref || pullRequest.headRefName || "",
    headSha: pullRequest.head?.sha || pullRequest.headSha || null,
    mergeCommitSha:
      pullRequest.merge_commit_sha || pullRequest.mergeCommitSha || null,
    mergedAt: pullRequest.merged_at || pullRequest.mergedAt || null,
    authorLogin,
    authorUrl:
      (typeof author === "object" && author?.html_url) ||
      (authorLogin ? `https://github.com/${authorLogin}` : null),
    authorName:
      (typeof author === "object" && author?.name) ||
      pullRequest.authorName ||
      authorLogin,
  };
}

export function classifyPullRequest({
  pullRequest,
  commits = [],
  integratedSha = null,
}) {
  const pr = normalizePullRequest(pullRequest);
  const classification = classifyCommits(commits);
  const contributors = new Map();
  const addContributor = (login, url, name, commitSha, subject) => {
    const key = login || name;
    if (!key) return;
    if (!contributors.has(key)) {
      contributors.set(key, {
        login: login || null,
        name: name || login || null,
        url: url || (login ? `https://github.com/${login}` : null),
        pullRequest: pr.number,
        pullRequestUrl: pr.url,
        commits: [],
      });
    }
    if (commitSha) {
      contributors.get(key).commits.push({
        sha: commitSha,
        subject: sanitizeUntrustedText(subject, 160),
      });
    }
  };
  if (pr.authorLogin) {
    addContributor(pr.authorLogin, pr.authorUrl, pr.authorName, null, pr.title);
  }
  for (const commit of classification.commits) {
    addContributor(
      commit.authorLogin,
      commit.authorUrl,
      commit.authorName,
      commit.sha,
      commit.subject,
    );
  }
  return {
    ...pr,
    integratedSha: integratedSha || pr.mergeCommitSha,
    commits: classification.commits,
    commitCount: classification.commitCount,
    commitTypes: classification.commitTypes,
    impact: classification.impact,
    breaking: classification.breaking,
    breakingChanges: classification.breakingChanges,
    nonConventional: classification.nonConventional,
    contributors: [...contributors.values()].sort((a, b) =>
      String(a.login || a.name).localeCompare(String(b.login || b.name), "en"),
    ),
  };
}

export function buildPreviewSummary({
  pullRequest,
  currentVersion,
  mode = "pr",
}) {
  const pr = normalizePullRequest(pullRequest);
  const impact = String(pullRequest.impact || "none").toUpperCase();
  const eligible = impact !== "NONE";
  const estimatedVersion = eligible
    ? nextVersionFromImpact(currentVersion, pullRequest.impact)
    : null;
  const estimated = estimatedVersion ? `v${estimatedVersion}` : "N/A";
  const gate = evaluateReleasePublicationGate({
    currentVersion,
    nextVersion: estimatedVersion || currentVersion,
    impact: pullRequest.impact || "none",
    channel: "stable",
    breakingChanges: pullRequest.breakingChanges || [],
    maintainerMajorApproval: Boolean(pullRequest.maintainerMajorApproval),
  });
  const lines = [
    `Pull Request: #${pr.number}`,
    `Current Version: v${String(currentVersion).replace(/^v/, "")}`,
    `Commits: ${pullRequest.commitCount ?? (pullRequest.commits || []).length}`,
    `Commit Types: ${(pullRequest.commitTypes || []).join(", ") || "none"}`,
    `Release Impact: ${impact}`,
    `Estimated Version: ${estimated}`,
    `Release Eligible: ${eligible ? "YES" : "NO"}`,
    `Breaking Changes: ${pullRequest.breaking ? "YES" : "NO"}`,
  ];
  if (gate.requiresApproval) {
    lines.push(`Approval Required: YES`);
    lines.push(`Publication Eligible: ${gate.publishEligible ? "YES" : "NO"}`);
    if (gate.blockReason) {
      lines.push(`Block Reason: ${gate.blockReason}`);
    }
  }
  if ((pullRequest.nonConventional || []).length) {
    lines.push(
      `Non-conventional Commits: ${pullRequest.nonConventional.length} (reported, not inferred as a version bump)`,
    );
  }
  if (mode === "pr") {
    lines.push(
      "Version note: estimate only; the release version is recalculated from the merged commit list on main.",
    );
  }
  return `${lines.join("\n")}\n`;
}

export function planReleaseSequence({
  pullRequests = [],
  currentVersion,
  tags = [],
  releases = [],
  manifest = null,
  processedPullRequests = [],
  isAncestor = null,
  baselineSha = null,
  regressionFloorVersion = null,
  includeManualReconciliation = false,
  manualPullRequests = [],
  onlyPullRequests = null,
} = {}) {
  if (!currentVersion) {
    throw new ReleaseLifecycleError(
      "BASELINE_VERSION_REQUIRED",
      "A stable baseline version is required to plan releases.",
    );
  }
  const manualSet = new Set((manualPullRequests || []).map(Number));
  const onlySet =
    onlyPullRequests && onlyPullRequests.length
      ? new Set(onlyPullRequests.map(Number))
      : null;
  const tagMap = new Map(
    (tags || []).map((tag) => [
      typeof tag === "string" ? tag : tag.name,
      typeof tag === "string" ? null : tag.sha || null,
    ]),
  );
  const releaseByTag = new Map(
    publishedStableReleases(releases).map((release) => [release.tag, release]),
  );
  const decisions = [];
  const releasesToPublish = [];
  const skippedManual = [];
  let versionCursor = String(currentVersion).replace(/^v/, "");
  const stableTags = stableTagEntries(tags);
  const highestStableVersion = stableTags[0]?.version || null;
  const regressionFloor = regressionFloorVersion || highestStableVersion;
  if (regressionFloor && compareSemver(versionCursor, regressionFloor) < 0) {
    throw new ReleaseLifecycleError(
      "REGRESSIVE_VERSION",
      `Current version ${versionCursor} is lower than the release baseline v${regressionFloor}; refusing to plan a regressive release.`,
    );
  }
  const previousStableVersionFor = (version) => {
    const candidates = [
      ...stableTags.map((tag) => tag.version),
      ...publishedStableReleases(releases).map((release) => release.version),
    ]
      .filter((candidate) => candidate !== version)
      .filter((candidate) => {
        try {
          return compareSemver(candidate, version) < 0;
        } catch {
          return false;
        }
      })
      .sort((a, b) => compareSemver(b, a));
    return candidates[0] || null;
  };

  const sorted = [...pullRequests].sort((a, b) => {
    const byDate = String(a.mergedAt || "").localeCompare(
      String(b.mergedAt || ""),
    );
    return byDate !== 0 ? byDate : Number(a.number) - Number(b.number);
  });

  for (const pr of sorted) {
    const number = Number(pr.number);
    if (onlySet && !onlySet.has(number)) continue;
    const alreadyProcessed = isPullRequestProcessed(
      pr,
      processedPullRequests,
      isAncestor,
      baselineSha,
    );
    if (alreadyProcessed) {
      decisions.push({
        number,
        integratedSha: pr.integratedSha || null,
        impact: pr.impact || "none",
        decision: "already-processed",
        releaseVersion: null,
        reason:
          "PR identity is already recorded in durable release state, tags, or release markers.",
      });
      continue;
    }
    if (!pr.impact) {
      throw new ReleaseLifecycleError(
        "PULL_REQUEST_NOT_CLASSIFIED",
        `PR #${number} must be classified before planning.`,
      );
    }

    // A tag already pointing at this exact integrated commit means the PR was
    // released earlier (or interrupted between tag and GitHub Release). Never
    // move the tag and never issue a second increment.
    const prIntegratedSha = pr.integratedSha || null;
    const releaseTargetSha = pr.releaseTargetSha || prIntegratedSha;
    const existingStableTag = stableTags.find(
      (tag) =>
        tag.sha &&
        ((prIntegratedSha && tag.sha === prIntegratedSha) ||
          (releaseTargetSha && tag.sha === releaseTargetSha)),
    );
    if (existingStableTag) {
      const release = releaseByTag.get(existingStableTag.name);
      if (release) {
        decisions.push({
          number,
          integratedSha: pr.integratedSha,
          impact: pr.impact,
          decision: "already-released",
          releaseVersion: existingStableTag.version,
          reason: `Stable tag ${existingStableTag.name} already points to the integrated commit and has a GitHub Release.`,
        });
        continue;
      }
      if (
        releasesToPublish.some(
          (item) => item.version === existingStableTag.version,
        )
      ) {
        throw new ReleaseLifecycleError(
          "DUPLICATE_RELEASE_VERSION",
          `Refusing duplicate recovery release v${existingStableTag.version} in the same plan.`,
        );
      }
      const recoveryPrevious =
        compareSemver(versionCursor, existingStableTag.version) < 0
          ? versionCursor
          : previousStableVersionFor(existingStableTag.version);
      decisions.push({
        number,
        integratedSha: prIntegratedSha,
        impact: pr.impact,
        decision: "recover-release",
        releaseVersion: existingStableTag.version,
        reason: `Stable tag ${existingStableTag.name} exists on the integrated commit without a GitHub Release; recover publication without moving the tag.`,
      });
      releasesToPublish.push({
        recovery: true,
        version: existingStableTag.version,
        tag: existingStableTag.name,
        previousVersion: recoveryPrevious,
        impact: pr.impact,
        integratedSha: existingStableTag.sha || releaseTargetSha,
        pullRequests: [pr],
        decisions: [
          {
            number,
            integratedSha: prIntegratedSha,
            impact: pr.impact,
            decision: "recover-release",
          },
        ],
      });
      if (compareSemver(existingStableTag.version, versionCursor) > 0) {
        versionCursor = existingStableTag.version;
      }
      continue;
    }

    if (manualSet.has(number) && !includeManualReconciliation) {
      skippedManual.push({ number, impact: pr.impact || "none" });
      decisions.push({
        number,
        integratedSha: pr.integratedSha || null,
        impact: pr.impact || "none",
        decision: "manual-reconciliation-required",
        releaseVersion: null,
        reason:
          "PR is listed in manualReconciliation; run the controlled reconciliation mode explicitly.",
      });
      continue;
    }

    if (pr.impact === "none") {
      decisions.push({
        number,
        integratedSha: pr.integratedSha || null,
        impact: "none",
        decision: "no-release",
        releaseVersion: null,
        reason:
          "All commits are non-releasable Conventional Commit types (NONE) or non-conventional; no version bump.",
      });
      continue;
    }

    const nextVersion = nextVersionFromImpact(versionCursor, pr.impact);
    const tag = `v${nextVersion}`;
    if (tagMap.has(tag)) {
      const existingSha = tagMap.get(tag);
      if (
        existingSha &&
        (existingSha === prIntegratedSha || existingSha === releaseTargetSha)
      ) {
        decisions.push({
          number,
          integratedSha: prIntegratedSha,
          publishedSha: existingSha,
          impact: pr.impact,
          decision: "recover-release",
          releaseVersion: nextVersion,
          reason: `Tag ${tag} already points to ${existingSha}.`,
        });
        releasesToPublish.push({
          recovery: true,
          version: nextVersion,
          tag,
          previousVersion: versionCursor,
          impact: pr.impact,
          integratedSha: existingSha,
          pullRequests: [pr],
          decisions: [
            {
              number,
              integratedSha: prIntegratedSha,
              publishedSha: existingSha,
              impact: pr.impact,
              decision: "recover-release",
            },
          ],
        });
        versionCursor = nextVersion;
        continue;
      }
      throw new ReleaseLifecycleError(
        "TAG_CONFLICT",
        `Planned tag ${tag} for PR #${number} already exists on ${existingSha || "unknown SHA"} (expected ${releaseTargetSha || "unknown"}). Never move or overwrite tags.`,
      );
    }
    if (releaseByTag.has(tag)) {
      throw new ReleaseLifecycleError(
        "RELEASE_CONFLICT",
        `Planned tag ${tag} already has a GitHub Release; refusing duplicate release.`,
      );
    }

    const previousVersion = versionCursor;
    versionCursor = nextVersion;
    const releaseRecord = {
      recovery: false,
      version: nextVersion,
      tag,
      previousVersion,
      impact: pr.impact,
      integratedSha: releaseTargetSha,
      pullRequests: [pr],
      decisions: [
        {
          number,
          integratedSha: prIntegratedSha,
          publishedSha: releaseTargetSha,
          impact: pr.impact,
          decision: "release",
          releaseVersion: nextVersion,
        },
      ],
    };
    releasesToPublish.push(releaseRecord);
    decisions.push({
      number,
      integratedSha: prIntegratedSha || null,
      publishedSha: releaseTargetSha,
      impact: pr.impact,
      decision: "release",
      releaseVersion: nextVersion,
      reason: `${pr.impact.toUpperCase()} impact from PR #${number} commits: ${(pr.commitTypes || []).join(", ") || "breaking"}.${releaseTargetSha !== prIntegratedSha ? ` Published SHA includes later metadata-only release commit(s): ${releaseTargetSha}.` : ""}`,
    });
  }

  // Record the analyzed commits and aggregate classification with each decision.
  const byNumber = new Map(
    (pullRequests || []).map((pr) => [Number(pr.number), pr]),
  );
  for (const decision of decisions) {
    const pr = byNumber.get(Number(decision.number));
    if (!pr) continue;
    decision.commitCount = pr.commitCount ?? (pr.commits || []).length;
    decision.commitTypes = pr.commitTypes || [];
    decision.breaking = Boolean(pr.breaking);
    decision.breakingChanges = pr.breakingChanges || [];
    decision.nonConventional = pr.nonConventional || [];
    decision.commits = (pr.commits || []).map((commit) => ({
      sha: commit.sha,
      subject: commit.subject,
      type: commit.type,
      scope: commit.scope,
      impact: commit.impact,
      breaking: Boolean(commit.breaking),
      conventional: Boolean(commit.conventional),
      validationErrors: commit.validationErrors || [],
    }));
  }

  // Ensure no version regression and no duplicate version in one plan.
  const seenVersions = new Set();
  for (const release of releasesToPublish) {
    if (seenVersions.has(release.version)) {
      throw new ReleaseLifecycleError(
        "DUPLICATE_RELEASE_VERSION",
        `Refusing duplicate release version v${release.version} in the same plan.`,
      );
    }
    seenVersions.add(release.version);
  }

  return {
    currentVersion: String(currentVersion).replace(/^v/, ""),
    finalVersion: versionCursor,
    decisions,
    releases: releasesToPublish,
    skippedManual,
    manifest,
  };
}

export function planOrphanTagReconciliation({
  orphanTags = [],
  manifest = null,
} = {}) {
  return orphanTags.map((tag) => {
    const version = tag.version || parseSemver(tag.name)?.version;
    const entry = (manifest?.releases || []).find(
      (release) => release.version === version,
    );
    if (!entry) {
      return {
        tag: tag.name,
        version,
        sha: tag.sha || null,
        action: "blocked",
        reason: `Stable tag ${tag.name} has no GitHub Release and no manifest entry; manual reconciliation required.`,
      };
    }
    if (entry.notesStatus === "changelog-only") {
      return {
        tag: tag.name,
        version,
        sha: tag.sha || null,
        action: "blocked",
        reason: `Stable tag ${tag.name} only has changelog metadata; manual release notes required.`,
      };
    }
    return {
      tag: tag.name,
      version,
      sha: tag.sha || null,
      action: "create-release",
      reason: `Stable tag ${tag.name} exists without a GitHub Release; recover the GitHub Release from manifest v${version} without moving the tag.`,
    };
  });
}

export function mergeReleaseState({
  state = null,
  decisions = [],
  releases = [],
  now = new Date().toISOString(),
} = {}) {
  const base = {
    schemaVersion: "1.0.0",
    processedPullRequests: Array.isArray(state?.processedPullRequests)
      ? [...state.processedPullRequests]
      : [],
    manualReconciliation: state?.manualReconciliation || {
      pullRequests: [],
      reason: "",
    },
    lastUpdated: now,
  };
  const map = new Map();
  for (const item of base.processedPullRequests) {
    const key = `${Number(item.number)}:${item.integratedSha || item.mergedSha || ""}`;
    map.set(key, item);
  }
  for (const decision of decisions) {
    if (!decision.number) continue;
    if (decision.decision === "manual-reconciliation-required") continue;
    const key = `${Number(decision.number)}:${decision.integratedSha || ""}`;
    map.set(key, {
      number: Number(decision.number),
      integratedSha: decision.integratedSha || null,
      impact: decision.impact || "none",
      decision: decision.decision,
      releaseVersion: decision.releaseVersion || null,
      reason: decision.reason || "",
      commitCount: decision.commitCount ?? null,
      commitTypes: decision.commitTypes || [],
      breaking: Boolean(decision.breaking),
      nonConventionalCount: (decision.nonConventional || []).length,
      commits: (decision.commits || []).map((commit) => ({
        sha: commit.sha,
        subject: commit.subject,
        type: commit.type,
        impact: commit.impact,
      })),
      processedAt: now,
    });
  }
  base.processedPullRequests = [...map.values()].sort((a, b) => {
    const byNumber = Number(a.number) - Number(b.number);
    return byNumber !== 0
      ? byNumber
      : String(a.integratedSha || "").localeCompare(
          String(b.integratedSha || ""),
        );
  });
  // Keep manual reconciliation list only for entries not yet processed.
  const processedNumbers = new Set(
    base.processedPullRequests.map((item) => Number(item.number)),
  );
  if (base.manualReconciliation?.pullRequests?.length) {
    base.manualReconciliation = {
      ...base.manualReconciliation,
      pullRequests: base.manualReconciliation.pullRequests.filter(
        (number) => !processedNumbers.has(Number(number)),
      ),
    };
  }
  return base;
}

export async function discoverPullRequestsForRelease({
  client,
  owner,
  repo,
  currentVersion,
  tags,
  releases,
  manifest,
  state,
  baseline,
  includeManualReconciliation = false,
  onlyPullRequests = null,
  isAncestor = null,
  expectedShaResolver = null,
} = {}) {
  const merged = await fetchMergedPullRequests(client, { base: "main" });
  const processed = collectProcessedPullRequests({ releases, manifest, state });
  const classified = [];
  for (const pr of merged) {
    if (
      onlyPullRequests &&
      !onlyPullRequests.map(Number).includes(Number(pr.number))
    ) {
      continue;
    }
    let integratedSha;
    if (typeof expectedShaResolver === "function") {
      integratedSha = await expectedShaResolver(pr);
    } else {
      integratedSha = resolveIntegratedSha({
        pullRequest: pr,
        timelineEvents: [],
        isAncestor,
      });
    }
    const commits = await fetchPullRequestCommits(client, pr.number, {
      expectedCount: Number(pr.commits || 0),
    });
    classified.push(
      classifyPullRequest({
        pullRequest: pr,
        commits,
        integratedSha,
      }),
    );
  }
  const plan = planReleaseSequence({
    pullRequests: classified,
    currentVersion,
    tags,
    releases,
    manifest,
    processedPullRequests: processed,
    isAncestor,
    baselineSha: baseline?.baselineSha || null,
    includeManualReconciliation,
    manualPullRequests: state?.manualReconciliation?.pullRequests || [],
    onlyPullRequests,
  });
  return {
    classified,
    processed,
    plan,
  };
}
