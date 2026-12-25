#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareSemver, parseSemver } from "../release-semver.mjs";
import {
  computeOciTags,
  evaluateReleasePublicationGate,
  sanitizeUntrustedText,
} from "./commit-policy.mjs";
import {
  buildPreviewSummary,
  classifyPullRequest,
  collectProcessedPullRequests,
  createGitHubClient,
  createReleaseMarker,
  determineStableBaseline,
  fetchAllPages,
  fetchMergedPullRequests,
  fetchPullRequestCommits,
  fetchReleases,
  GitHubApiError,
  isPullRequestProcessed,
  mergeReleaseState,
  parseReleaseMarker,
  planOrphanTagReconciliation,
  planReleaseSequence,
  ReleaseLifecycleError,
  resolveIntegratedSha,
} from "./release-lifecycle.mjs";
import {
  MANIFEST_PATH,
  RELEASE_STATE_PATH,
  generateReleaseDocs,
  loadManifest,
} from "./generate-release-docs.mjs";
import {
  extractReleaseNotesBody,
  validateReleaseDocs,
} from "./validate-release-docs.mjs";
import { buildDocsIndex } from "../build-docs-index.mjs";

export class ReleaseCliError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ReleaseCliError";
    this.code = code;
  }
}

function run(
  command,
  args,
  { cwd = process.cwd(), allowFailure = false } = {},
) {
  try {
    return execFileSync(command, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    if (allowFailure) return null;
    const stderr =
      error && typeof error === "object" && "stderr" in error
        ? String(error.stderr || "").trim()
        : "";
    throw new ReleaseCliError(
      "COMMAND_FAILED",
      `${command} ${args.join(" ")} failed${stderr ? `: ${stderr}` : ""}`,
    );
  }
}

export function resolveRepo(explicit, root = process.cwd()) {
  if (explicit && explicit.includes("/")) {
    const [owner, repo] = explicit.split("/");
    return { owner, repo };
  }
  const slug = process.env.GITHUB_REPOSITORY;
  if (slug && slug.includes("/")) {
    const [owner, repo] = slug.split("/");
    return { owner, repo };
  }
  const remote = run("git", ["remote", "get-url", "origin"], {
    cwd: root,
    allowFailure: true,
  });
  const match = remote?.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/);
  if (match) return { owner: match[1], repo: match[2] };
  throw new ReleaseCliError(
    "REPOSITORY_REQUIRED",
    "Unable to determine GitHub repository. Pass --repo owner/name or set GITHUB_REPOSITORY.",
  );
}

function resolveToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  return run("gh", ["auth", "token"], { allowFailure: true }) || "";
}

function gitTags(root) {
  const names = run("git", ["tag", "--list"], {
    cwd: root,
    allowFailure: true,
  });
  if (!names) return [];
  return names
    .split("\n")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({
      name,
      sha: run("git", ["rev-list", "-n", "1", name], {
        cwd: root,
        allowFailure: true,
      }),
    }));
}

function loadReleaseState(root) {
  const file = path.join(root, RELEASE_STATE_PATH);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function isAncestorOf(root, sha, baseSha = "HEAD") {
  if (!sha || !baseSha) return false;
  const exists = run("git", ["cat-file", "-e", `${sha}^{commit}`], {
    cwd: root,
    allowFailure: true,
  });
  if (exists === null) return false;
  return (
    run("git", ["merge-base", "--is-ancestor", sha, baseSha], {
      cwd: root,
      allowFailure: true,
    }) !== null
  );
}

function isAncestorOfMain(root, sha) {
  return isAncestorOf(root, sha, "HEAD");
}

export function resolveReleaseTargetSha(root, integratedSha, mainHeadSha) {
  if (!integratedSha || !mainHeadSha || integratedSha === mainHeadSha) {
    return integratedSha;
  }
  if (!isAncestorOf(root, integratedSha, mainHeadSha)) return integratedSha;
  const commits = run(
    "git",
    ["rev-list", "--reverse", `${integratedSha}..${mainHeadSha}`],
    { cwd: root, allowFailure: true },
  );
  if (!commits) return integratedSha;
  const allowedFiles = new Set([
    "README.md",
    "README.pt-BR.md",
    "CHANGELOG.md",
    "package.json",
    "apps/api/package.json",
    "apps/web/package.json",
    "scripts/release-semver.mjs",
  ]);
  const isAllowedFile = (file) =>
    allowedFiles.has(file) ||
    file.startsWith("docs/") ||
    file.startsWith(".github/workflows/") ||
    file.startsWith("scripts/release/") ||
    file.startsWith("packages/core/test/");
  let lastAllowed = null;
  let hasFormattingFix = false;
  for (const sha of commits
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)) {
    const subject =
      run("git", ["show", "-s", "--format=%s", sha], {
        cwd: root,
        allowFailure: true,
      }) || "";
    if (!/^(ci|chore|docs)\(release\):/.test(subject)) break;
    const files = run(
      "git",
      ["diff-tree", "--no-commit-id", "--name-only", "-r", sha],
      { cwd: root, allowFailure: true },
    );
    if (!files) break;
    const allowed = files
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .every(isAllowedFile);
    if (!allowed) break;
    lastAllowed = sha;
    if (/^ci\(release\):.*\bformat/i.test(subject)) hasFormattingFix = true;
  }
  return lastAllowed && hasFormattingFix ? lastAllowed : integratedSha;
}

function findCommitByPullRequest(root, number) {
  return run(
    "git",
    ["log", "--format=%H", "--grep", `(#${number})`, "-n", "1", "HEAD"],
    { cwd: root, allowFailure: true },
  );
}

function parseNumberList(value) {
  if (!value) return null;
  const numbers = String(value)
    .split(",")
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item) && item > 0);
  return numbers.length ? numbers : null;
}

function parseArgs(argv) {
  const [command = "help", ...rest] = argv;
  const args = {
    command,
    repo: "",
    mode: "auto",
    prs: null,
    pr: null,
    dryRun: false,
    apply: false,
    output: "",
    planFile: "",
    summaryFile: "",
    root: process.cwd(),
    date: "",
    skipSyncPr: false,
    dispatchCi: false,
    currentVersion: "",
    emitGithubOutput: false,
    skipValidators: false,
  };
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === "--") continue;
    if (token === "--repo") args.repo = rest[++i] || "";
    else if (token === "--mode") args.mode = rest[++i] || "auto";
    else if (token === "--prs") args.prs = parseNumberList(rest[++i]);
    else if (token === "--pr") args.pr = Number(rest[++i]);
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--apply") args.apply = true;
    else if (token === "--output") args.output = rest[++i] || "";
    else if (token === "--plan-file") args.planFile = rest[++i] || "";
    else if (token === "--summary-file") args.summaryFile = rest[++i] || "";
    else if (token === "--root") args.root = path.resolve(rest[++i] || ".");
    else if (token === "--date") args.date = rest[++i] || "";
    else if (token === "--skip-sync-pr") args.skipSyncPr = true;
    else if (token === "--dispatch-ci") args.dispatchCi = true;
    else if (token === "--current-version")
      args.currentVersion = rest[++i] || "";
    else if (token === "--emit-github-output") args.emitGithubOutput = true;
    else if (token === "--skip-validators") args.skipValidators = true;
    else if (token === "--help" || token === "-h") args.command = "help";
    else {
      throw new ReleaseCliError(
        "UNKNOWN_ARGUMENT",
        `Unknown argument: ${token}`,
      );
    }
  }
  return args;
}

async function buildContext(args) {
  const root = args.root;
  const { owner, repo } = resolveRepo(args.repo, root);
  const client = createGitHubClient({
    token: resolveToken(),
    owner,
    repo,
  });
  return { root, owner, repo, client };
}

async function fetchTimelineEvents(client, number) {
  return fetchAllPages(
    client,
    `/repos/${client.owner}/${client.repo}/issues/${number}/events`,
    { perPage: 100, maxPages: 20, label: `PR #${number} timeline` },
  );
}

function sortReleasesByVersion(releases) {
  return [...releases].sort((a, b) => {
    try {
      return compareSemver(a.version, b.version);
    } catch {
      return String(a.version).localeCompare(String(b.version), "en");
    }
  });
}

function maxVersion(versions) {
  let best = null;
  for (const version of versions.filter(Boolean)) {
    if (!parseSemver(version)) continue;
    if (!best || compareSemver(version, best) > 0) best = version;
  }
  return best;
}

function previousVersionFor(version, versions) {
  const candidates = versions
    .filter(Boolean)
    .filter((candidate) => candidate !== version)
    .filter((candidate) => parseSemver(candidate))
    .filter((candidate) => compareSemver(candidate, version) < 0)
    .sort((a, b) => compareSemver(b, a));
  return candidates[0] || null;
}

function enrichDecisionWithPullRequest(decision, pr) {
  return {
    ...decision,
    commitCount: pr.commitCount ?? (pr.commits || []).length,
    commitTypes: pr.commitTypes || [],
    breaking: Boolean(pr.breaking),
    breakingChanges: pr.breakingChanges || [],
    nonConventional: pr.nonConventional || [],
    commits: (pr.commits || []).map((commit) => ({
      sha: commit.sha,
      subject: commit.subject,
      type: commit.type,
      scope: commit.scope,
      impact: commit.impact,
      breaking: Boolean(commit.breaking),
      conventional: Boolean(commit.conventional),
      validationErrors: commit.validationErrors || [],
    })),
  };
}

export function findReleaseMetadataRepairs({
  releases = [],
  manifest = null,
} = {}) {
  const repairs = new Map();
  for (const release of releases) {
    if (release?.draft || release?.prerelease) continue;
    const marker = parseReleaseMarker(release?.body);
    if (!marker || !marker.version || !marker.pullRequests?.length) continue;
    const entry = (manifest?.releases || []).find(
      (item) => item.version === marker.version,
    );
    const needsRepair =
      !entry ||
      entry.status !== "published" ||
      (marker.integratedSha &&
        (entry.integratedSha || entry.sourceRevision) !== marker.integratedSha);
    if (!needsRepair) continue;
    for (const markerPr of marker.pullRequests) {
      const number = Number(markerPr.number);
      if (!Number.isInteger(number) || number <= 0) continue;
      repairs.set(number, {
        version: marker.version,
        integratedSha: marker.integratedSha || markerPr.mergedSha || null,
        number,
      });
    }
  }
  return repairs;
}

async function createPlan(args) {
  const { root, owner, repo, client } = await buildContext(args);
  const tags = gitTags(root);
  const releases = await fetchReleases(client);
  const manifest = loadManifest(root);
  const state = loadReleaseState(root);
  const packageVersion = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  ).version;
  const baseline = determineStableBaseline({
    tags,
    releases,
    packageVersion,
  });
  const currentVersion =
    args.currentVersion.replace(/^v/, "") ||
    baseline.planningBaseVersion ||
    baseline.baselineVersion;
  if (!currentVersion) {
    throw new ReleaseCliError(
      "BASELINE_VERSION_REQUIRED",
      "Unable to determine a stable baseline version.",
    );
  }
  const regressionFloorVersion =
    baseline.latestPublished?.version || baseline.baselineVersion;
  const ancestryBaselineSha =
    baseline.publishedBaselineSha || baseline.baselineSha;
  const includeManual = args.mode === "reconcile";
  const manualNumbers = state?.manualReconciliation?.pullRequests || [];
  const onlyPullRequests = args.prs || null;
  const orphanShas = new Set(
    baseline.orphanTags.map((tag) => tag.sha).filter(Boolean),
  );

  // Published GitHub Releases whose marker is not reflected yet in the local
  // manifest (for example, sync PR failed or is still unmerged) require a
  // sync-only regeneration; they must never trigger a second version bump.
  const repairMarkersByNumber = findReleaseMetadataRepairs({
    releases,
    manifest,
  });
  const manifestVersions = manifest.releases.map((entry) => entry.version);

  const mainHeadSha = run("git", ["rev-parse", "HEAD"], { cwd: root });
  const processed = collectProcessedPullRequests({ releases, manifest, state });
  const merged = await fetchMergedPullRequests(client, { base: "main" });
  const prefiltered = [];
  const repairRequests = [];
  const skippedProcessed = [];
  const skippedManual = [];
  for (const pr of merged) {
    if (onlyPullRequests && !onlyPullRequests.includes(Number(pr.number))) {
      continue;
    }
    const repairMarker = repairMarkersByNumber.get(Number(pr.number));
    if (repairMarker && pr.merged_at) {
      repairRequests.push({ pr, marker: repairMarker });
      continue;
    }
    const shaCandidate = pr.merge_commit_sha || null;
    const processedMatch = isPullRequestProcessed(
      { number: pr.number, integratedSha: shaCandidate },
      processed,
      (sha, baseSha) => isAncestorOf(root, sha, baseSha || ancestryBaselineSha),
      ancestryBaselineSha,
    );
    if (processedMatch) {
      skippedProcessed.push({
        number: Number(pr.number),
        integratedSha: shaCandidate,
      });
      continue;
    }
    const manualGuard =
      manualNumbers.map(Number).includes(Number(pr.number)) &&
      !includeManual &&
      !repairMarker;
    if (manualGuard && orphanShas.size === 0) {
      skippedManual.push({
        number: Number(pr.number),
        reason:
          "Listed in manualReconciliation; run controlled reconciliation mode.",
      });
      continue;
    }
    prefiltered.push({ pr, manualGuard });
  }

  const skippedUnreachable = [];
  async function classifyMergedPr(pr, preferredSha = null) {
    let timeline = [];
    let integratedSha = null;
    try {
      if (preferredSha && isAncestorOfMain(root, preferredSha)) {
        integratedSha = preferredSha;
      } else {
        if (!pr.merge_commit_sha) {
          timeline = await fetchTimelineEvents(client, pr.number);
        }
        integratedSha = resolveIntegratedSha({
          pullRequest: pr,
          timelineEvents: timeline,
          findCommitByPullRequest: (number) =>
            findCommitByPullRequest(root, number),
          isAncestor: (sha) => isAncestorOfMain(root, sha),
        });
      }
    } catch (error) {
      if (
        error instanceof ReleaseLifecycleError &&
        error.code === "INTEGRATED_SHA_NOT_FOUND"
      ) {
        // A PR merged after this workflow's checked-out main commit is not
        // reachable yet; leave it for the next run instead of aborting all
        // release processing.
        skippedUnreachable.push({
          number: Number(pr.number),
          reason: error.message,
        });
        return null;
      }
      throw error;
    }
    const commits = await fetchPullRequestCommits(client, pr.number, {
      expectedCount: Number(pr.commits || 0),
    });
    return classifyPullRequest({ pullRequest: pr, commits, integratedSha });
  }

  const classified = [];
  for (const { pr, manualGuard } of prefiltered) {
    const result = await classifyMergedPr(pr);
    if (!result) continue;
    if (manualGuard && !orphanShas.has(result.integratedSha)) {
      skippedManual.push({
        number: Number(pr.number),
        reason:
          "Listed in manualReconciliation; run controlled reconciliation mode.",
      });
      continue;
    }
    result.releaseTargetSha = resolveReleaseTargetSha(
      root,
      result.integratedSha,
      mainHeadSha,
    );
    classified.push(result);
  }
  const repairClassified = [];
  for (const { pr, marker } of repairRequests) {
    const result = await classifyMergedPr(pr, marker.integratedSha);
    if (result) repairClassified.push({ classified: result, marker });
  }

  const plan = planReleaseSequence({
    pullRequests: classified,
    currentVersion,
    tags,
    releases,
    manifest,
    processedPullRequests: processed,
    isAncestor: (sha, baseSha) =>
      isAncestorOf(root, sha, baseSha || ancestryBaselineSha),
    baselineSha: ancestryBaselineSha,
    regressionFloorVersion,
    includeManualReconciliation: includeManual,
    manualPullRequests: manualNumbers,
    onlyPullRequests,
  });

  const knownVersions = [
    ...manifestVersions,
    ...releases
      .filter((release) => !release.draft && !release.prerelease)
      .map((release) => parseSemver(release.tag_name || "")?.version)
      .filter(Boolean),
    ...plan.releases.map((release) => release.version),
  ];

  for (const { classified: prRecord, marker } of repairClassified.sort((a, b) =>
    compareSemver(a.marker.version, b.marker.version),
  )) {
    if (plan.releases.some((release) => release.version === marker.version)) {
      continue;
    }
    const tag = `v${marker.version}`;
    const existingTag = tags.find((item) => item.name === tag);
    if (
      existingTag?.sha &&
      marker.integratedSha &&
      existingTag.sha !== marker.integratedSha
    ) {
      throw new ReleaseCliError(
        "TAG_CONFLICT",
        `Tag ${tag} points to ${existingTag.sha}, but the GitHub Release marker records ${marker.integratedSha}.`,
      );
    }
    const previousVersion = previousVersionFor(marker.version, knownVersions);
    const decision = enrichDecisionWithPullRequest(
      {
        number: prRecord.number,
        integratedSha: marker.integratedSha,
        impact: prRecord.impact,
        decision: "sync-repair",
        releaseVersion: marker.version,
        reason: `Release ${tag} is published with a marker but its metadata is missing from the local manifest; regenerate metadata through the normal sync PR without bumping again.`,
      },
      prRecord,
    );
    plan.decisions.push(decision);
    plan.releases.push({
      recovery: false,
      syncOnly: true,
      version: marker.version,
      tag,
      previousVersion,
      impact: prRecord.impact,
      integratedSha: marker.integratedSha,
      pullRequests: [prRecord],
      decisions: [decision],
    });
    knownVersions.push(marker.version);
  }

  const orphanReconciliations = [];
  const orphanPlan = planOrphanTagReconciliation({
    orphanTags: baseline.orphanTags,
    manifest,
  });
  const coveredTags = new Set(plan.releases.map((release) => release.tag));
  for (const action of orphanPlan) {
    if (coveredTags.has(action.tag)) continue;
    if (action.action === "create-release" && action.sha) {
      const previousVersion = previousVersionFor(action.version, knownVersions);
      const decision = {
        number: null,
        integratedSha: action.sha,
        impact: "none",
        decision: "recover-orphan-tag-release",
        releaseVersion: action.version,
        reason: action.reason,
        commitTypes: [],
        commits: [],
      };
      plan.decisions.push(decision);
      plan.releases.push({
        recovery: true,
        orphanOnly: true,
        version: action.version,
        tag: action.tag,
        previousVersion,
        impact: "none",
        integratedSha: action.sha,
        pullRequests: [],
        decisions: [decision],
      });
      knownVersions.push(action.version);
    } else {
      orphanReconciliations.push(action);
    }
  }

  plan.releases = sortReleasesByVersion(plan.releases);
  const releaseVersions = plan.releases.map((release) => release.version);
  const seenVersions = new Set();
  for (const version of releaseVersions) {
    if (seenVersions.has(version)) {
      throw new ReleaseCliError(
        "DUPLICATE_RELEASE_VERSION",
        `Refusing duplicate release version v${version} in one plan.`,
      );
    }
    seenVersions.add(version);
  }
  plan.finalVersion =
    maxVersion([plan.finalVersion, ...releaseVersions]) || plan.finalVersion;

  const allDecisions = [
    ...plan.decisions,
    ...skippedProcessed.map((item) => ({
      ...item,
      impact: "unknown",
      decision: "already-processed",
      releaseVersion: null,
      reason:
        "PR identity or integrated commit is already covered by release state/tags/markers.",
    })),
    ...skippedManual.map((item) => ({
      ...item,
      integratedSha: null,
      impact: "unknown",
      decision: "manual-reconciliation-required",
      releaseVersion: null,
    })),
    ...skippedUnreachable.map((item) => ({
      number: item.number,
      integratedSha: null,
      impact: "unknown",
      decision: "pending-next-run",
      releaseVersion: null,
      reason: item.reason,
    })),
  ].sort((a, b) => Number(a.number || 0) - Number(b.number || 0));

  return {
    schemaVersion: "1.0.0",
    generatedAt: new Date().toISOString(),
    repository: `${owner}/${repo}`,
    mode: args.mode,
    baseline: {
      version: baseline.baselineVersion,
      planningBaseVersion: baseline.planningBaseVersion,
      tag: baseline.baselineTag,
      sha: baseline.baselineSha,
      publishedSha: baseline.publishedBaselineSha,
      source: baseline.baselineSource,
      latestPublishedRelease: baseline.latestPublished
        ? {
            tag: baseline.latestPublished.tag,
            version: baseline.latestPublished.version,
            publishedAt: baseline.latestPublished.publishedAt,
          }
        : null,
      orphanTags: baseline.orphanTags.map((tag) => ({
        name: tag.name,
        version: tag.version,
        sha: tag.sha,
      })),
    },
    currentVersion,
    finalVersion: plan.finalVersion,
    decisions: allDecisions,
    releases: plan.releases,
    skippedManual: [
      ...plan.skippedManual,
      ...skippedManual.map((item) => ({
        number: item.number,
        reason: item.reason,
      })),
    ],
    orphanReconciliations,
  };
}

async function commandPlan(args) {
  const planArgs = { ...args };
  if (args.command === "reconcile" && args.mode === "auto") {
    planArgs.mode = "reconcile";
  }
  const plan = await createPlan(planArgs);
  const json = JSON.stringify(plan, null, 2) + "\n";
  if (args.output) {
    fs.mkdirSync(path.dirname(path.resolve(args.output)), { recursive: true });
    fs.writeFileSync(args.output, json, "utf8");
  }
  if (process.env.GITHUB_OUTPUT && args.emitGithubOutput) {
    const releasesJson = plan.releases.length
      ? JSON.stringify(
          plan.releases.map((release) => ({
            version: release.version,
            tag: release.tag,
            integratedSha: release.integratedSha,
            recovery: Boolean(release.recovery),
            orphanOnly: Boolean(release.orphanOnly),
          })),
        )
      : JSON.stringify([{ skip: true }]);
    const currentCommitSha = process.env.GITHUB_SHA?.trim() || "";
    // Older pending releases were already validated by push CI on main with
    // the workflow of their own era; re-gating them with today's workflow
    // breaks when CI scripts or package.json evolve (see run 51656612277).
    const gateReleases = plan.releases.filter(
      (release) =>
        !release.orphanOnly &&
        !(
          Array.isArray(release.decisions) &&
          release.decisions.length > 0 &&
          release.decisions.every((d) => d.decision === "sync-repair")
        ) &&
        (!currentCommitSha || release.integratedSha === currentCommitSha),
    );
    const gateReleasesJson = gateReleases.length
      ? JSON.stringify(
          gateReleases.map((release) => ({
            version: release.version,
            tag: release.tag,
            integratedSha: release.integratedSha,
            recovery: Boolean(release.recovery),
          })),
        )
      : JSON.stringify([{ skip: true }]);
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      [
        `has_releases=${plan.releases.length > 0}`,
        `releases_json=${releasesJson}`,
        `has_gate_releases=${gateReleases.length > 0}`,
        `gate_releases_json=${gateReleasesJson}`,
        `final_version=${plan.finalVersion}`,
        `current_version=${plan.currentVersion}`,
      ].join("\n") + "\n",
      "utf8",
    );
  }
  process.stdout.write(json);
  if (args.command === "reconcile" && !args.apply) {
    // Safe default: reconciliation without --apply is a dry-run.
    return;
  }
  if (args.command === "reconcile" && args.apply) {
    await executePlan({ ...args, planFile: args.output || "" }, plan);
  }
}

async function commandPreview(args) {
  if (!args.pr) {
    throw new ReleaseCliError("PR_REQUIRED", "--pr <number> is required.");
  }
  const { root, client } = await buildContext(args);
  const tags = gitTags(root);
  const releases = await fetchReleases(client);
  const baseline = determineStableBaseline({
    tags,
    releases,
    packageVersion: JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    ).version,
  });
  const currentVersion =
    args.currentVersion.replace(/^v/, "") || baseline.baselineVersion;
  const pr = await client.request(
    "GET",
    `/repos/${client.owner}/${client.repo}/pulls/${args.pr}`,
  );
  const commits = await fetchPullRequestCommits(client, args.pr, {
    expectedCount: Number(pr.commits || 0),
  });
  let integratedSha = null;
  if (pr.merged && pr.merge_commit_sha) integratedSha = pr.merge_commit_sha;
  const classified = classifyPullRequest({
    pullRequest: pr,
    commits,
    integratedSha,
  });
  const summary = buildPreviewSummary({
    pullRequest: classified,
    currentVersion,
    mode: pr.merged ? "merged" : "pr",
  });
  if (args.summaryFile) {
    fs.mkdirSync(path.dirname(path.resolve(args.summaryFile)), {
      recursive: true,
    });
    fs.writeFileSync(args.summaryFile, summary, "utf8");
  }
  process.stdout.write(summary);
}

function buildGeneratorInputs(release) {
  const commits = [];
  const pullRequests = [];
  const contributorDetails = [];
  for (const pr of release.pullRequests) {
    for (const commit of pr.commits || []) {
      const body = String(commit.message || "")
        .split("\n")
        .slice(1)
        .map((line) => sanitizeUntrustedText(line, 1000))
        .join("\n")
        .trim();
      commits.push({
        sha: commit.sha,
        subject: sanitizeUntrustedText(commit.subject, 400),
        body,
        author: sanitizeUntrustedText(
          commit.authorLogin || commit.authorName || "",
          120,
        ),
        authorLogin: sanitizeUntrustedText(commit.authorLogin || "", 120),
        authorUrl: commit.authorUrl || "",
      });
    }
    pullRequests.push({
      number: pr.number,
      title: pr.title,
      body: pr.body || "",
      labels: pr.labels || [],
      url: pr.url,
      mergeCommit: pr.integratedSha || release.integratedSha,
      commits: (pr.commits || []).map((commit) => commit.sha),
      authorLogin: pr.authorLogin || "",
      authorUrl: pr.authorUrl || "",
      authorName: pr.authorName || "",
      impact: pr.impact || release.impact || "none",
      contributorLogins: (pr.contributors || [])
        .map((contributor) => contributor.login)
        .filter(Boolean),
    });
    for (const contributor of pr.contributors || []) {
      contributorDetails.push({
        login: contributor.login
          ? sanitizeUntrustedText(contributor.login, 100)
          : null,
        name: sanitizeUntrustedText(
          contributor.name || contributor.login || "",
          160,
        ),
        url:
          typeof contributor.url === "string" &&
          /^https:\/\/github\.com\/[A-Za-z0-9_.-]+$/.test(contributor.url)
            ? contributor.url
            : null,
        pullRequests: [{ number: pr.number, url: pr.url }],
        commits: contributor.commits || [],
      });
    }
  }
  return { commits, pullRequests, contributorDetails };
}

function createDryRunRoot(root) {
  const tempRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "meetstack-release-dry-run-"),
  );
  const copyFile = (relative) => {
    const source = path.join(root, relative);
    if (!fs.existsSync(source)) return;
    const target = path.join(tempRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(source, target, { recursive: true });
  };
  for (const relative of [
    "package.json",
    "CHANGELOG.md",
    "README.md",
    "README.pt-BR.md",
    "apps/api/package.json",
    "apps/web/package.json",
    "docs/releases",
    "docs/published",
  ]) {
    copyFile(relative);
  }
  return tempRoot;
}

function mergeContributorDetails(details) {
  const map = new Map();
  for (const item of details) {
    const key = item.login || item.name;
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, {
        login: item.login || null,
        name: item.name || item.login || "",
        url: item.url || null,
        pullRequests: [],
        commits: [],
      });
    }
    const target = map.get(key);
    for (const pr of item.pullRequests || []) {
      if (!target.pullRequests.some((entry) => entry.number === pr.number)) {
        target.pullRequests.push(pr);
      }
    }
    for (const commit of item.commits || []) {
      if (!target.commits.some((entry) => entry.sha === commit.sha)) {
        target.commits.push(commit);
      }
    }
  }
  return [...map.values()];
}

export function preparePlannedReleases({
  root,
  plan,
  date = "",
  dryRun = false,
  now = new Date().toISOString(),
}) {
  let workingRoot = root;
  let tempRoot = null;
  try {
    if (dryRun) {
      tempRoot = createDryRunRoot(root);
      workingRoot = tempRoot;
    }
    const manifestBefore = loadManifest(workingRoot);
    const state = loadReleaseState(workingRoot);
    const generatedState = mergeReleaseState({
      state,
      decisions: plan.decisions || [],
      releases: plan.releases || [],
      now,
    });
    const plannedFiles = new Set();
    const preparedReleases = [];
    let currentManifest = manifestBefore;

    for (const release of sortReleasesByVersion(plan.releases || [])) {
      let existingEntry = currentManifest.releases.find(
        (entry) => entry.version === release.version,
      );
      if (release.syncOnly && existingEntry) {
        const matchesPublishedMarker =
          existingEntry.status === "published" &&
          (!release.integratedSha ||
            (existingEntry.integratedSha || existingEntry.sourceRevision) ===
              release.integratedSha);
        if (!matchesPublishedMarker) {
          const manifestPath = path.join(workingRoot, MANIFEST_PATH);
          const diskManifest = loadManifest(workingRoot);
          const filteredManifest = {
            ...diskManifest,
            releases: diskManifest.releases.filter(
              (entry) => entry.version !== release.version,
            ),
          };
          fs.writeFileSync(
            manifestPath,
            JSON.stringify(filteredManifest, null, 2) + "\n",
            "utf8",
          );
          currentManifest = filteredManifest;
          existingEntry = null;
        }
      }
      if (
        existingEntry &&
        (release.orphanOnly ||
          ["published", "candidate", "changelog-only"].includes(
            existingEntry.status,
          ))
      ) {
        if (existingEntry.notesStatus === "changelog-only") {
          throw new ReleaseCliError(
            "ORPHAN_NOTES_UNAVAILABLE",
            `Release v${release.version} only has changelog metadata; cannot recover GitHub Release notes automatically.`,
          );
        }
        const body = extractReleaseNotesBody(workingRoot, existingEntry, "en");
        if (!body.trim()) {
          throw new ReleaseCliError(
            "ORPHAN_NOTES_UNAVAILABLE",
            `Release v${release.version} has no published release notes body.`,
          );
        }
        const manifestPullRequests = (existingEntry.pullRequests || []).map(
          (pr) =>
            typeof pr === "number"
              ? { number: pr }
              : {
                  ...pr,
                  integratedSha:
                    pr.integratedSha ||
                    pr.mergedSha ||
                    existingEntry.integratedSha ||
                    release.integratedSha,
                },
        );
        preparedReleases.push({
          ...release,
          pullRequests:
            release.pullRequests?.length > 0
              ? release.pullRequests
              : manifestPullRequests,
          entry: existingEntry,
          notesBody: body,
          generated: false,
        });
        continue;
      }

      const inputs = buildGeneratorInputs(release);
      const prPlan = {
        version: release.version,
        previousVersion: release.previousVersion,
        previousTag: release.previousVersion
          ? `v${release.previousVersion}`
          : null,
        integratedSha: release.integratedSha,
        date: date || plan.releaseDate || new Date().toISOString().slice(0, 10),
        releaseType: "stable",
        status: "published",
        commits: inputs.commits,
        pullRequests: inputs.pullRequests,
        contributorDetails: mergeContributorDetails(inputs.contributorDetails),
        state: generatedState,
      };
      // Dry-run writes to an isolated temporary copy so sequential releases
      // see the same manifest/CHANGELOG state as a real execution.
      const result = generateReleaseDocs({
        root: workingRoot,
        version: release.version,
        releaseType: "stable",
        date: prPlan.date,
        prPlan,
        dryRun: false,
      });
      for (const file of result.changedFiles) plannedFiles.add(file);
      for (const file of result.summary.files) plannedFiles.add(file);
      currentManifest = result.manifest;
      const entry = result.entry;
      const notesBody = extractReleaseNotesBody(workingRoot, entry, "en");
      preparedReleases.push({
        ...release,
        entry,
        notesBody,
        generated: true,
      });
    }

    return {
      preparedReleases,
      manifest: currentManifest,
      state: generatedState,
      plannedFiles: [...plannedFiles].sort(),
    };
  } finally {
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  }
}

function maybeFormat(root, files) {
  const prettier = path.join(root, "node_modules", ".bin", "prettier");
  const existing = files.filter((file) => fs.existsSync(path.join(root, file)));
  if (!existing.length) return;
  if (!fs.existsSync(prettier)) {
    throw new ReleaseCliError(
      "PRETTIER_UNAVAILABLE",
      "Prettier is required to format generated release metadata before publication. Run pnpm install --frozen-lockfile.",
    );
  }
  try {
    run(prettier, ["--write", ...existing], { cwd: root });
  } catch (error) {
    throw new ReleaseCliError(
      "PRETTIER_FAILED",
      `Failed to format generated release metadata: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function runValidators(root, versions) {
  for (const version of versions) {
    const validation = validateReleaseDocs({
      root,
      version,
      tag: `v${version}`,
      checkCatalog: true,
      requireZeroPending: true,
    });
    if (!validation.ok) {
      throw new ReleaseCliError(
        "RELEASE_DOCS_VALIDATION_FAILED",
        `v${version} release documentation validation failed: ${validation.errors.join("; ")}`,
      );
    }
  }
  const script = (name, args = []) => {
    const file = path.join(root, "scripts", name);
    if (!fs.existsSync(file)) return;
    run(process.execPath, [file, ...args], { cwd: root });
  };
  script("build-docs-index.mjs", ["--check"]);
  script("validate-docs.mjs");
  script("validate-i18n.mjs");
  script("validate-readme-parity.mjs");
}

export async function ensureTag(client, { tag, sha }) {
  const refEndpoint = `/repos/${client.owner}/${client.repo}/git/ref/tags/${encodeURIComponent(tag)}`;
  const existing = await client.request("GET", refEndpoint, { allow404: true });
  if (existing && existing.status !== 404) {
    const existingPayload = existing.data ?? existing;
    let existingSha = existingPayload.object.sha;
    if (existingPayload.object.type === "tag") {
      const tagObject = await client.request(
        "GET",
        `/repos/${client.owner}/${client.repo}/git/tags/${existingSha}`,
      );
      existingSha = (tagObject.data ?? tagObject).object.sha;
    }
    if (existingSha !== sha) {
      throw new ReleaseCliError(
        "TAG_CONFLICT",
        `Tag ${tag} already exists on ${existingSha} (expected ${sha}). Never move or overwrite tags.`,
      );
    }
    return { created: false, sha };
  }
  try {
    await client.request(
      "POST",
      `/repos/${client.owner}/${client.repo}/git/refs`,
      { body: { ref: `refs/tags/${tag}`, sha } },
    );
    return { created: true, sha };
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 422) {
      const race = await client.request("GET", refEndpoint, { allow404: true });
      if (race && race.status !== 404) {
        const racePayload = race.data ?? race;
        let raceSha = racePayload.object.sha;
        if (racePayload.object.type === "tag") {
          const tagObject = await client.request(
            "GET",
            `/repos/${client.owner}/${client.repo}/git/tags/${raceSha}`,
          );
          raceSha = (tagObject.data ?? tagObject).object.sha;
        }
        if (raceSha === sha) return { created: false, sha };
        throw new ReleaseCliError(
          "TAG_CONFLICT",
          `Tag ${tag} already exists on ${raceSha} (expected ${sha}). Never move or overwrite tags.`,
        );
      }
    }
    throw error;
  }
}

export async function ensureGitHubRelease(
  client,
  { release, body, prerelease = false },
) {
  const marker = createReleaseMarker({
    version: release.version,
    integratedSha: release.integratedSha,
    pullRequests: release.pullRequests || [],
  });
  const fullBody = `${body.trimEnd()}\n\n${marker}\n`;
  const endpoint = `/repos/${client.owner}/${client.repo}/releases/tags/${encodeURIComponent(release.tag)}`;
  const existing = await client.request("GET", endpoint, { allow404: true });
  if (existing && existing.status !== 404) {
    const existingPayload = existing.data ?? existing;
    const existingMarker = parseReleaseMarker(existingPayload.body);
    if (
      existingMarker &&
      existingMarker.version === release.version &&
      existingMarker.integratedSha === release.integratedSha
    ) {
      return {
        created: false,
        idempotent: true,
        url: existingPayload.html_url || null,
      };
    }
    throw new ReleaseCliError(
      "RELEASE_CONFLICT",
      `GitHub Release ${release.tag} already exists without a matching release marker; refusing to overwrite it.`,
    );
  }
  try {
    const created = await client.request(
      "POST",
      `/repos/${client.owner}/${client.repo}/releases`,
      {
        body: {
          tag_name: release.tag,
          target_commitish: release.integratedSha,
          name: `MeetStack ${release.tag}`,
          body: fullBody,
          draft: false,
          prerelease: Boolean(prerelease),
        },
      },
    );
    return { created: true, idempotent: false, url: created.html_url || null };
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 422) {
      const race = await client.request("GET", endpoint, { allow404: true });
      if (race && race.status !== 404) {
        const racePayload = race.data ?? race;
        const markerValue = parseReleaseMarker(racePayload.body);
        if (
          markerValue &&
          markerValue.version === release.version &&
          markerValue.integratedSha === release.integratedSha
        ) {
          return {
            created: false,
            idempotent: true,
            url: racePayload.html_url || null,
          };
        }
      }
    }
    throw error;
  }
}

function publishSummaryBranch({ root, files, branch, message }) {
  if (!files.length) return { branch: null, committed: false };
  const gitDir = path.join(root, ".git");
  if (!fs.existsSync(gitDir)) return { branch: null, committed: false };
  for (const file of files) {
    if (!fs.existsSync(path.join(root, file))) continue;
    run("git", ["add", "--", file], { cwd: root });
  }
  const diff = run("git", ["diff", "--cached", "--quiet"], {
    cwd: root,
    allowFailure: true,
  });
  if (diff !== null) return { branch: null, committed: false };
  run("git", ["checkout", "-B", branch], { cwd: root });
  run(
    "git",
    [
      "-c",
      "user.name=github-actions[bot]",
      "-c",
      "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit",
      "-m",
      message,
    ],
    { cwd: root },
  );
  run("git", ["push", "origin", `HEAD:refs/heads/${branch}`], { cwd: root });
  return { branch, committed: true };
}

function branchVersion(branch) {
  const match = /^release-sync\/v(.+)$/.exec(branch || "");
  if (!match) return null;
  return parseSemver(match[1])?.version || null;
}

export async function findOpenSyncPrBranch(
  client,
  isPending = async () => true,
) {
  const pulls = await fetchAllPages(
    client,
    `/repos/${client.owner}/${client.repo}/pulls`,
    {
      query: { state: "open", base: "main" },
      perPage: 100,
      maxPages: 10,
      label: "open release-sync pull requests",
    },
  );
  const baseRepo = `${client.owner}/${client.repo}`;
  const branches = pulls
    .filter(
      (pr) =>
        pr?.head?.repo?.full_name === baseRepo &&
        pr?.head?.ref &&
        branchVersion(pr.head.ref),
    )
    .map((pr) => pr.head.ref);
  branches.sort((a, b) => compareSemver(branchVersion(b), branchVersion(a)));
  for (const branch of branches) {
    if (await isPending(branch)) return branch;
  }
  return null;
}

export function hasPendingSyncMetadata(mainManifest, branchManifest) {
  const published = branchManifest.releases.filter(
    (entry) => entry.status === "published",
  );
  return (
    !published.length ||
    published.some((entry) => {
      const sha = entry.integratedSha || entry.sourceRevision;
      return (
        !sha ||
        !mainManifest.releases.some(
          (current) =>
            current.version === entry.version &&
            current.status === "published" &&
            (current.integratedSha || current.sourceRevision) === sha,
        )
      );
    })
  );
}

async function findRemoteSyncBranch(root, isPending) {
  const output = run(
    "git",
    ["ls-remote", "--heads", "origin", "refs/heads/release-sync/v*"],
    { cwd: root, allowFailure: true },
  );
  if (!output) return null;
  const candidates = output
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[1] || "")
    .map((ref) => ref.replace(/^refs\/heads\//, ""))
    .filter((branch) => branchVersion(branch));
  candidates.sort((a, b) => compareSemver(branchVersion(b), branchVersion(a)));
  for (const branch of candidates) {
    if (await isPending(branch)) return branch;
  }
  return null;
}

async function checkoutPendingSyncBranch({ root, client }) {
  if (!fs.existsSync(path.join(root, ".git"))) return null;
  const manifest = loadManifest(root);
  const checkedBranches = new Map();
  const isPending = async (candidate) => {
    if (checkedBranches.has(candidate)) return checkedBranches.get(candidate);
    run("git", ["fetch", "origin", `refs/heads/${candidate}`], { cwd: root });
    const branchManifest = JSON.parse(
      run("git", ["show", `FETCH_HEAD:${MANIFEST_PATH}`], { cwd: root }),
    );
    const pending = hasPendingSyncMetadata(manifest, branchManifest);
    checkedBranches.set(candidate, pending);
    return pending;
  };
  const openBranch = await findOpenSyncPrBranch(client, isPending);
  const branch = openBranch || (await findRemoteSyncBranch(root, isPending));
  if (!branch) return null;
  const mainSha = run("git", ["rev-parse", "HEAD"], { cwd: root });
  run("git", ["fetch", "origin", `refs/heads/${branch}`], { cwd: root });
  run("git", ["checkout", "-B", branch, "FETCH_HEAD"], { cwd: root });
  try {
    run(
      "git",
      [
        "-c",
        "user.name=github-actions[bot]",
        "-c",
        "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "merge",
        "--no-edit",
        mainSha,
      ],
      { cwd: root },
    );
  } catch (error) {
    run("git", ["merge", "--abort"], { cwd: root, allowFailure: true });
    throw new ReleaseCliError(
      "SYNC_BRANCH_CONFLICT",
      `Pending sync branch ${branch} cannot be merged cleanly with main ${mainSha}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return branch;
}

async function createOrUpdateSyncPr({ client, branch, title, body }) {
  const owner = client.owner;
  const existing = await client.request(
    "GET",
    `/repos/${client.owner}/${client.repo}/pulls`,
    { query: { state: "open", head: `${owner}:${branch}`, base: "main" } },
  );
  if (Array.isArray(existing) && existing.length > 0) {
    const number = existing[0].number;
    const updated = await client.request(
      "PATCH",
      `/repos/${client.owner}/${client.repo}/pulls/${number}`,
      { body: { title, body } },
    );
    return {
      number,
      url: updated.html_url || existing[0].html_url,
      updated: true,
    };
  }
  const created = await client.request(
    "POST",
    `/repos/${client.owner}/${client.repo}/pulls`,
    { body: { title, head: branch, base: "main", body } },
  );
  return { number: created.number, url: created.html_url, updated: false };
}

export async function executePlan(args, existingPlan = null) {
  const { root, owner, repo, client } = await buildContext(args);
  const plan =
    existingPlan ||
    (args.planFile
      ? JSON.parse(fs.readFileSync(args.planFile, "utf8"))
      : await createPlan(args));
  const dryRun = Boolean(args.dryRun && !args.apply);
  const date = args.date || new Date().toISOString().slice(0, 10);
  const pendingSyncBranch = dryRun
    ? null
    : await checkoutPendingSyncBranch({ root, client });

  const prepared = preparePlannedReleases({
    root,
    plan,
    date,
    dryRun,
  });

  if (dryRun) {
    const summary = {
      dryRun: true,
      mode: plan.mode,
      baseline: plan.baseline,
      currentVersion: plan.currentVersion,
      finalVersion: plan.finalVersion,
      decisions: plan.decisions,
      releases: prepared.preparedReleases.map((release) => ({
        version: release.version,
        tag: release.tag,
        integratedSha: release.integratedSha,
        recovery: release.recovery,
        generated: release.generated,
        previousVersion: release.previousVersion,
        impact: release.impact,
        pullRequests: release.pullRequests.map((pr) => pr.number),
      })),
      orphanReconciliations: plan.orphanReconciliations,
      plannedFiles: prepared.plannedFiles,
    };
    process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
    return summary;
  }

  // Validate generated documentation before creating any tag or release.
  if (prepared.plannedFiles.length) {
    maybeFormat(root, prepared.plannedFiles);
    buildDocsIndex({ root, write: true });
  }
  if (!args.skipValidators) {
    runValidators(
      root,
      prepared.preparedReleases.map((release) => release.version),
    );
  }

  // Reconcile orphan tags before publishing new versions. Unrecoverable
  // orphan tags are reported as warnings instead of blocking unrelated
  // releases that already have complete notes.
  const orphanWarnings = [];
  for (const orphan of plan.orphanReconciliations || []) {
    if (orphan.action !== "create-release") {
      orphanWarnings.push({ tag: orphan.tag, reason: orphan.reason });
      continue;
    }
    const entry = (prepared.manifest.releases || []).find(
      (item) => item.version === orphan.version,
    );
    const body = entry ? extractReleaseNotesBody(root, entry, "en") : "";
    if (!body.trim()) {
      orphanWarnings.push({
        tag: orphan.tag,
        reason: `Cannot reconcile orphan tag ${orphan.tag}: release notes body is unavailable.`,
      });
      continue;
    }
    if (!isAncestorOfMain(root, orphan.sha)) {
      orphanWarnings.push({
        tag: orphan.tag,
        reason: `Tag ${orphan.tag} (${orphan.sha}) is not reachable from main.`,
      });
      continue;
    }
    await ensureTag(client, { tag: orphan.tag, sha: orphan.sha });
    await ensureGitHubRelease(client, {
      release: {
        version: orphan.version,
        tag: orphan.tag,
        integratedSha: orphan.sha,
        pullRequests: entry?.pullRequests || [],
      },
      body,
    });
  }

  const published = [];
  const approvalSha = String(
    process.env.MEETSTACK_MAJOR_APPROVAL_SHA || "",
  ).trim();
  const approvalVersion = String(
    process.env.MEETSTACK_MAJOR_APPROVAL_VERSION || "",
  )
    .trim()
    .replace(/^v/, "");

  for (const release of prepared.preparedReleases) {
    if (!isAncestorOfMain(root, release.integratedSha)) {
      throw new ReleaseCliError(
        "INTEGRATED_SHA_NOT_ON_MAIN",
        `Release ${release.tag} targets ${release.integratedSha}, which is not reachable from main.`,
      );
    }
    const channel = release.channel || "stable";
    const maintainerMajorApproval =
      Boolean(approvalSha) &&
      approvalSha === release.integratedSha &&
      approvalVersion === String(release.version).replace(/^v/, "");
    const gate = evaluateReleasePublicationGate({
      currentVersion: plan.currentVersion,
      nextVersion: release.version,
      impact: release.impact || "patch",
      channel,
      breakingChanges: release.breakingChanges || [],
      maintainerMajorApproval,
    });
    if (!gate.publishEligible) {
      throw new ReleaseCliError(
        "RELEASE_PUBLICATION_BLOCKED",
        `Publication blocked for ${release.tag} (${release.integratedSha}): ${gate.blockReason}`,
      );
    }
    const ociTags = computeOciTags(release.version, release.integratedSha, {
      channel,
    });
    const tagResult = await ensureTag(client, {
      tag: release.tag,
      sha: release.integratedSha,
    });
    const releaseResult = await ensureGitHubRelease(client, {
      release,
      body: release.notesBody,
    });
    published.push({
      version: release.version,
      tag: release.tag,
      integratedSha: release.integratedSha,
      ociTags,
      tagResult,
      release: releaseResult,
      pullRequests: release.pullRequests.map((pr) => pr.number),
    });
  }

  let syncPr = null;
  if (
    !args.skipSyncPr &&
    (prepared.preparedReleases.length > 0 || pendingSyncBranch)
  ) {
    const finalVersion = plan.finalVersion;
    const branch = pendingSyncBranch || `release-sync/v${finalVersion}`;
    const filesToCommit = [
      ...new Set([
        ...prepared.plannedFiles,
        "apps/web/src/docs/generated/docs-catalog.json",
        "apps/web/src/docs/generated/search-pt-BR.json",
        "apps/web/src/docs/generated/search-en.json",
      ]),
    ];
    const title = `chore(release): sync v${finalVersion} release metadata and documentation`;
    const shaLines = prepared.preparedReleases
      .map(
        (release) =>
          `- \`v${release.version}\` — published code SHA \`${release.integratedSha}\` (PR ${release.pullRequests.map((pr) => `#${pr.number}`).join(", ") || "orphan-tag-recovery"})`,
      )
      .join("\n");
    const body = [
      "## Summary",
      "",
      "Automated release metadata synchronization generated after successful publication.",
      "",
      "### Published code SHAs",
      "",
      shaLines,
      "",
      "### Metadata relation to the published code",
      "",
      "Each tag and GitHub Release points to the PR merge SHA integrated on `main`.",
      "The generated `CHANGELOG.md`, versioned release notes, release manifest,",
      "release index, README version blocks, Documentation Portal catalog, and",
      "package versions in this PR describe those published SHAs. `sourceRevision`,",
      "`integratedSha`, `docs/releases/vX.Y.Z/release-metadata.json`, and the",
      "GitHub Release marker record the exact mapping between generated metadata",
      "and published code. This PR was opened through the normal branch/PR flow",
      "to preserve `main` protection and Rulesets; no bypass, force push, or",
      "administrative permission is used.",
      "",
      "### Generated files",
      "",
      filesToCommit.map((file) => `- \`${file}\``).join("\n"),
      "",
    ].join("\n");
    const branchResult = publishSummaryBranch({
      root,
      files: filesToCommit,
      branch,
      message: title,
    });
    const prBranch = branchResult.committed ? branch : pendingSyncBranch;
    if (prBranch) {
      syncPr = await createOrUpdateSyncPr({
        client,
        branch: prBranch,
        title,
        body,
      });
      if (args.dispatchCi && process.env.GITHUB_TOKEN) {
        try {
          await client.request(
            "POST",
            `/repos/${owner}/${repo}/actions/workflows/ci.yml/dispatches`,
            { body: { ref: prBranch } },
          );
        } catch (error) {
          syncPr.ciDispatchWarning =
            error instanceof Error ? error.message : String(error);
        }
      }
    }
  }

  const summary = {
    dryRun: false,
    mode: plan.mode,
    currentVersion: plan.currentVersion,
    finalVersion: plan.finalVersion,
    published,
    syncPullRequest: syncPr,
    orphanWarnings,
    plannedFiles: prepared.plannedFiles,
  };
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
  return summary;
}

async function commandPrepare(args) {
  let plan;
  if (args.planFile) {
    plan = JSON.parse(fs.readFileSync(args.planFile, "utf8"));
  } else {
    plan = await createPlan({ ...args, mode: args.mode || "auto" });
  }
  const prepared = preparePlannedReleases({
    root: args.root,
    plan,
    date: args.date,
    dryRun: args.dryRun,
  });
  if (!args.dryRun && prepared.plannedFiles.length) {
    maybeFormat(args.root, prepared.plannedFiles);
    buildDocsIndex({ root: args.root, write: true });
  }
  process.stdout.write(
    JSON.stringify(
      {
        dryRun: args.dryRun,
        currentVersion: plan.currentVersion,
        finalVersion: plan.finalVersion,
        releases: prepared.preparedReleases.map((release) => ({
          version: release.version,
          tag: release.tag,
          integratedSha: release.integratedSha,
          recovery: release.recovery,
          generated: release.generated,
          previousVersion: release.previousVersion,
          changeCount: release.entry?.changeCount ?? null,
          translationPending: release.entry?.translationPending?.length ?? 0,
        })),
        plannedFiles: prepared.plannedFiles,
      },
      null,
      2,
    ) + "\n",
  );
}

function commandValidate(args) {
  const root = args.root;
  const result = validateReleaseDocs({
    root,
    version: args.currentVersion ? args.currentVersion.replace(/^v/, "") : null,
    checkCatalog: true,
    requireZeroPending: false,
  });
  if (!result.ok) {
    throw new ReleaseCliError(
      "RELEASE_VALIDATION_FAILED",
      result.errors.join("; "),
    );
  }
  const manifest = result.manifest;
  const latest = manifest.releases[0];
  const parsed = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  if (latest && parsed.version !== latest.version) {
    throw new ReleaseCliError(
      "VERSION_MISMATCH",
      `package.json version ${parsed.version} must match latest manifest release ${latest.version}.`,
    );
  }
  const tagSha = latest
    ? run("git", ["rev-list", "-n", "1", `v${latest.version}`], {
        cwd: root,
        allowFailure: true,
      })
    : null;
  process.stdout.write(
    JSON.stringify(
      {
        ok: true,
        latestVersion: latest?.version || null,
        latestTagSha: tagSha,
        releases: manifest.releases.length,
        warnings: result.warnings,
      },
      null,
      2,
    ) + "\n",
  );
}

function printHelp() {
  process.stdout.write(
    [
      "Usage: node scripts/release/release-cli.mjs <command> [options]",
      "",
      "Commands:",
      "  plan       Discover merged PRs and compute per-PR release decisions",
      "  preview    Classify one PR and print the Release Preview summary (--pr N)",
      "  prepare    Generate release documentation from a plan (--plan-file or live plan)",
      "  execute    Prepare, validate, publish tags/releases, and open metadata sync PR",
      "  reconcile  Controlled reconciliation of manual/historical PRs (dry-run by default; --apply to publish)",
      "  reconcile-tags  Report/repair stable tags without GitHub Release",
      "  validate   Validate release docs, manifest, package version, and latest tag",
      "",
      "Options: --repo owner/repo --mode auto|reconcile --prs 38,37 --pr N --dry-run --apply",
      "         --output file --plan-file file --summary-file file --date YYYY-MM-DD",
      "         --root dir --skip-sync-pr --dispatch-ci --emit-github-output",
      "",
    ].join("\n"),
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.command === "help") printHelp();
    else if (args.command === "plan") await commandPlan(args);
    else if (args.command === "preview") await commandPreview(args);
    else if (args.command === "prepare") await commandPrepare(args);
    else if (args.command === "execute") await executePlan(args);
    else if (args.command === "reconcile") await commandPlan(args);
    else if (args.command === "reconcile-tags") {
      const plan = await createPlan({
        ...args,
        mode: "reconcile",
        dryRun: true,
      });
      process.stdout.write(
        JSON.stringify(plan.orphanReconciliations, null, 2) + "\n",
      );
      if (args.apply) {
        await executePlan({ ...args, mode: "reconcile" }, plan);
      }
    } else if (args.command === "validate") commandValidate(args);
    else {
      throw new ReleaseCliError(
        "UNKNOWN_COMMAND",
        `Unknown command: ${args.command}`,
      );
    }
  } catch (error) {
    const code =
      error instanceof ReleaseCliError ||
      error instanceof ReleaseLifecycleError ||
      error instanceof GitHubApiError
        ? error.code
        : "ERROR";
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[release-cli:${code}] ${message}`);
    process.exit(1);
  }
}
