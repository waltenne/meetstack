import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  classifyCommitMessage,
  classifyCommits,
  nextVersionFromImpact,
  VALID_CONVENTIONAL_TYPES,
} from "../../../scripts/release/commit-policy.mjs";
import {
  buildPreviewSummary,
  classifyPullRequest,
  collectProcessedPullRequests,
  createGitHubClient,
  createReleaseMarker,
  determineStableBaseline,
  fetchMergedPullRequests,
  fetchPullRequestCommits,
  isPullRequestProcessed,
  mergeReleaseState,
  parseReleaseMarker,
  planOrphanTagReconciliation,
  planReleaseSequence,
  resolveIntegratedSha,
} from "../../../scripts/release/release-lifecycle.mjs";
import {
  ensureGitHubRelease,
  ensureTag,
  findOpenSyncPrBranch,
  findReleaseMetadataRepairs,
  hasPendingSyncMetadata,
  preparePlannedReleases,
  resolveReleaseTargetSha,
} from "../../../scripts/release/release-cli.mjs";
import {
  MANIFEST_PATH,
  RELEASE_STATE_PATH,
  buildStructuredChanges,
} from "../../../scripts/release/generate-release-docs.mjs";
import { validateReleaseDocs } from "../../../scripts/release/validate-release-docs.mjs";
import { buildDocsIndex } from "../../../scripts/build-docs-index.mjs";

const tempRoots: string[] = [];

function createRoot() {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "meetstack-release-lifecycle-"),
  );
  tempRoots.push(root);
  for (const dir of [
    "apps/api",
    "apps/web",
    "docs/releases",
    "docs/published/en",
    "docs/published/pt-BR",
  ]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify(
      { name: "meetstack-monorepo", version: "0.2.0", private: true },
      null,
      2,
    ) + "\n",
  );
  for (const file of ["apps/api/package.json", "apps/web/package.json"]) {
    fs.writeFileSync(
      path.join(root, file),
      JSON.stringify({ name: file, version: "0.2.0", private: true }, null, 2) +
        "\n",
    );
  }
  fs.writeFileSync(
    path.join(root, "CHANGELOG.md"),
    "# Changelog\n\n## [0.2.0] - 2026-12-15\n\n### Added\n- Foundation\n",
  );
  fs.writeFileSync(
    path.join(root, "README.md"),
    "# MeetStack\n\n<!-- release-current:start -->\nold\n<!-- release-current:end -->\n",
  );
  fs.writeFileSync(
    path.join(root, "README.pt-BR.md"),
    "# MeetStack\n\n<!-- release-current:start -->\nold\n<!-- release-current:end -->\n",
  );
  fs.writeFileSync(
    path.join(root, "docs/releases/README.md"),
    "# MeetStack Releases\n\n## Estado atual\n\n<!-- release-index:start -->\nplaceholder\n<!-- release-index:end -->\n",
  );
  fs.writeFileSync(
    path.join(root, MANIFEST_PATH),
    JSON.stringify(
      {
        schemaVersion: "1.0.0",
        generatorVersion: "1.0.0",
        releases: [
          {
            version: "0.2.0",
            previousVersion: "0.1.2",
            releaseType: "stable",
            isPrerelease: false,
            status: "published",
            date: "2026-12-15",
            sourceRevision: "5e6caf854e1302746ecc5990aa48eb7652457f76",
            generatedAt: "2026-12-15T00:00:00.000Z",
            compareUrl:
              "https://github.com/waltenne/meetstack/compare/v0.1.2...v0.2.0",
            githubReleaseUrl:
              "https://github.com/waltenne/meetstack/releases/tag/v0.2.0",
            availableLanguages: [],
            documents: {},
            knownLimitations: { "pt-BR": [], en: [] },
            translationPending: [],
            changeCount: null,
            notesStatus: "changelog-only",
          },
        ],
      },
      null,
      2,
    ) + "\n",
  );
  return root;
}

function fakeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const map = new Map(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => map.get(name.toLowerCase()) ?? null },
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

function prCommits(prNumber: number, messages: string[]) {
  return messages.map((message, index) => ({
    sha: `${String(prNumber).padStart(2, "0")}${String(index).padStart(6, "0")}${"a".repeat(32)}`,
    commit: {
      message,
      author: { name: "Contributor", email: "contributor@example.com" },
    },
    author: {
      login: "rdenadai",
      html_url: "https://github.com/rdenadai",
    },
  }));
}

function makePr(number: number, mergedAt: string, mergeCommitSha: string) {
  return {
    number,
    title: `PR ${number}`,
    html_url: `https://github.com/waltenne/meetstack/pull/${number}`,
    state: "closed",
    merged_at: mergedAt,
    merge_commit_sha: mergeCommitSha,
    base: { ref: "main" },
    head: {
      ref: `feature/${number}`,
      sha: `${mergeCommitSha.slice(0, 7)}0000`,
    },
    user: { login: "rdenadai", html_url: "https://github.com/rdenadai" },
    labels: [],
    commits: 1,
  };
}

const PR_DEFINITIONS = {
  36: {
    mergedAt: "2026-12-16T23:23:16Z",
    sha: "f0e4b40de42a60fc8b002c24e170121ebdd5b300",
    messages: ["fix(deps): migrate Tailwind CSS to v4.3.5 (#36)"],
  },
  37: {
    mergedAt: "2026-12-17T16:16:24Z",
    sha: "b8873b7c2e7464f8d89fc061b202d3bffa6c058a",
    messages: [
      "test(contracts): cover schema validation edge cases",
      "test(realtime): cover envelope creation and validation rules",
      "test(crm): cover service rules, reports and CSV import/export",
      "test(mascot-racer): cover race engine and session lifecycle rules",
    ],
  },
  38: {
    mergedAt: "2026-12-17T16:15:54Z",
    sha: "73d9770a4120c4e12021db4db17a1111ca64cc29",
    messages: [
      "chore(i18n): check parity of every locale directory against pt-BR",
      "feat(i18n): add Spanish (es) UI catalog (#38)",
    ],
  },
} as const;

function classifiedPr(number: keyof typeof PR_DEFINITIONS) {
  const def = PR_DEFINITIONS[number];
  const pr = makePr(number, def.mergedAt, def.sha);
  return classifyPullRequest({
    pullRequest: pr,
    commits: prCommits(number, [...def.messages]),
    integratedSha: def.sha,
  });
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("Official Conventional Commits and SemVer policy", () => {
  it("classifies every supported type, scope, and breaking indicator", () => {
    expect(VALID_CONVENTIONAL_TYPES).toEqual([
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
    ]);
    for (const type of VALID_CONVENTIONAL_TYPES) {
      const result = classifyCommitMessage(`${type}(scope): description`);
      expect(result.conventional).toBe(true);
      expect(result.type).toBe(type);
      expect(result.scope).toBe("scope");
    }
    expect(classifyCommitMessage("feat!: drop legacy API")).toMatchObject({
      conventional: true,
      breaking: true,
      impact: "major",
    });
    expect(
      classifyCommitMessage("fix(api)!: change response shape"),
    ).toMatchObject({ breaking: true, impact: "major" });
    expect(
      classifyCommitMessage(
        "feat: add endpoint\n\nBREAKING CHANGE: clients must migrate",
      ),
    ).toMatchObject({ breaking: true, impact: "major" });
    expect(
      classifyCommitMessage(
        "docs: update guide\n\nBREAKING-CHANGE: remove old URL",
      ),
    ).toMatchObject({ conventional: true, breaking: true, impact: "major" });
    expect(
      classifyCommitMessage(
        "fix: bug\n\nBREAKING CHANGE: first line\ncontinuation line",
      ).breakingNotes,
    ).toEqual(["first line continuation line"]);
  });

  it("applies priority MAJOR > MINOR > PATCH > NONE and flags non-conventional commits", () => {
    const cases: Array<[string[], string]> = [
      [["docs: a", "ci: b"], "none"],
      [["docs: a", "test: b", "chore: c"], "none"],
      [["fix: a", "docs: b"], "patch"],
      [["fix: a", "fix: b", "fix: c"], "patch"],
      [["feat: a", "fix: b", "docs: c"], "minor"],
      [["feat: a", "feat: b", "feat: c"], "minor"],
      [["feat: a", "test: b", "ci: c"], "minor"],
      [["feat: a", "fix: b", "fix: c\n\nBREAKING CHANGE: x"], "major"],
      [["chore: c\n\nBREAKING-CHANGE: x", "ci: d"], "major"],
      [["docs!: update", "ci: b"], "major"],
      [["refactor: a", "test: b"], "none"],
      [["perf: a", "docs: b"], "patch"],
      [["refactor: a", "style: c", "build: d"], "none"],
      [["revert: b"], "patch"],
    ];
    for (const [messages, expected] of cases) {
      expect(classifyCommits(messages).impact).toBe(expected);
    }
    const nonConventional = classifyCommits([
      "update stuff without convention",
      "fix: valid",
    ]);
    expect(nonConventional.nonConventional).toHaveLength(1);
    expect(nonConventional.nonConventional[0].subject).toBe(
      "update stuff without convention",
    );
    expect(nonConventional.impact).toBe("patch");
  });

  it("increments MAJOR for breaking changes in 0.x and post-1.0, and suppresses bumps for NONE", () => {
    expect(nextVersionFromImpact("0.2.0", "major")).toBe("1.0.0");
    expect(nextVersionFromImpact("1.2.0", "major")).toBe("2.0.0");
    expect(nextVersionFromImpact("0.2.0", "minor")).toBe("0.3.0");
    expect(nextVersionFromImpact("0.2.0", "patch")).toBe("0.2.1");
    expect(nextVersionFromImpact("0.2.0", "none")).toBe("0.2.0");
    expect(classifyCommits(["docs!: breaking guide"]).impact).toBe("major");
  });
});

describe("Per-PR classification and planning", () => {
  it("preserves PR body metadata for optional release note sections and classifies PR #37/#38", () => {
    const prWithBody = classifyPullRequest({
      pullRequest: {
        ...makePr(39, "2026-12-17T18:00:00Z", "d".repeat(40)),
        body: "## Release Notes\n\n**PT-BR:** Texto\n\n**EN:** Text\n\n### Breaking Changes\n\nNone.",
      },
      commits: prCommits(39, ["feat(api): new endpoint"]),
      integratedSha: "d".repeat(40),
    });
    expect(prWithBody.body).toContain("### Breaking Changes");
    const pr37 = classifiedPr(37);
    const pr38 = classifiedPr(38);
    expect(pr37.impact).toBe("none");
    expect(pr37.commitTypes).toEqual(["test"]);
    expect(pr38.impact).toBe("minor");
    expect(pr38.commitTypes).toEqual(["chore", "feat"]);
    expect(pr38.contributors[0]).toMatchObject({
      login: "rdenadai",
      pullRequest: 38,
    });
  });

  it("produces v0.3.0 for PR #38 from v0.2.0 and only one release for ten feat commits", () => {
    const pr = classifyPullRequest({
      pullRequest: makePr(50, "2026-12-17T18:00:00Z", "c".repeat(40)),
      commits: prCommits(
        50,
        Array.from(
          { length: 10 },
          (_, index) => `feat(core): feature ${index}`,
        ),
      ),
      integratedSha: "c".repeat(40),
    });
    const plan = planReleaseSequence({
      pullRequests: [pr],
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
    });
    expect(plan.releases).toHaveLength(1);
    expect(plan.releases[0]).toMatchObject({
      version: "0.3.0",
      tag: "v0.3.0",
      integratedSha: "c".repeat(40),
    });
  });

  it("reconciles PRs #36, #38, #37 in merge order and records NONE without release", () => {
    const prs = [classifiedPr(37), classifiedPr(38), classifiedPr(36)];
    const plan = planReleaseSequence({
      pullRequests: prs,
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
    });
    expect(
      plan.releases.map(
        (release: {
          version: string;
          pullRequests: Array<{ number: number }>;
          integratedSha: string;
        }) => ({
          version: release.version,
          prs: release.pullRequests.map((pr) => pr.number),
          sha: release.integratedSha,
        }),
      ),
    ).toEqual([
      {
        version: "0.2.1",
        prs: [36],
        sha: PR_DEFINITIONS[36].sha,
      },
      {
        version: "0.3.0",
        prs: [38],
        sha: PR_DEFINITIONS[38].sha,
      },
    ]);
    expect(plan.finalVersion).toBe("0.3.0");
    const decision37 = plan.decisions.find((item: any) => item.number === 37);
    expect(decision37).toMatchObject({
      impact: "none",
      decision: "no-release",
      releaseVersion: null,
    });
  });

  it("skips PRs in manual reconciliation during auto mode and includes them in reconcile mode", () => {
    const prs = [classifiedPr(38)];
    const auto = planReleaseSequence({
      pullRequests: prs,
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [],
      manualPullRequests: [36, 37, 38],
      includeManualReconciliation: false,
    });
    expect(auto.releases).toHaveLength(0);
    expect(auto.skippedManual.map((item: any) => item.number)).toEqual([38]);

    const reconcile = planReleaseSequence({
      pullRequests: prs,
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [],
      manualPullRequests: [36, 37, 38],
      includeManualReconciliation: true,
    });
    expect(reconcile.releases.map((item: any) => item.version)).toEqual([
      "0.3.0",
    ]);
  });

  it("is idempotent per PR and never increments again for a processed PR", () => {
    const pr38 = classifiedPr(38);
    const markerBody = `notes\n\n${createReleaseMarker({
      version: "0.3.0",
      integratedSha: pr38.integratedSha,
      pullRequests: [pr38],
    })}`;
    const processed = collectProcessedPullRequests({
      releases: [
        {
          tag_name: "v0.3.0",
          draft: false,
          prerelease: false,
          body: markerBody,
        },
      ],
    });
    expect(parseReleaseMarker(markerBody)).toMatchObject({
      version: "0.3.0",
      integratedSha: pr38.integratedSha,
    });
    const plan = planReleaseSequence({
      pullRequests: [pr38],
      currentVersion: "0.3.0",
      tags: ["v0.3.0"],
      releases: [
        {
          tag_name: "v0.3.0",
          draft: false,
          prerelease: false,
          body: markerBody,
        },
      ],
      processedPullRequests: processed,
      baselineSha: pr38.integratedSha,
      isAncestor: (sha: string, base: string) => Boolean(sha && base),
    });
    expect(plan.releases).toHaveLength(0);
    expect(plan.decisions[0].decision).toBe("already-processed");
  });

  it("ignores pre-releases, detects orphan tags, and handles tag conflicts/partial publication", () => {
    const baseline = determineStableBaseline({
      tags: [
        { name: "v0.2.0", sha: "sha-020" },
        { name: "v0.3.0-rc.1", sha: "sha-rc" },
        { name: "v0.2.1", sha: "sha-021" },
      ],
      releases: [
        {
          tag_name: "v0.2.0",
          draft: false,
          prerelease: false,
          published_at: "2026-12-16T00:00:00Z",
        },
        {
          tag_name: "v0.3.0-rc.1",
          draft: false,
          prerelease: true,
          published_at: "2026-12-17T00:00:00Z",
        },
      ],
      packageVersion: "9.9.9",
    });
    expect(baseline.baselineVersion).toBe("0.2.1");
    expect(baseline.publishedBaselineSha).toBe("sha-020");
    expect(baseline.orphanTags.map((tag: any) => tag.name)).toEqual(["v0.2.1"]);

    const reconciliation = planOrphanTagReconciliation({
      orphanTags: baseline.orphanTags,
      manifest: {
        releases: [{ version: "0.2.1", notesStatus: "versioned" }],
      },
    });
    expect(reconciliation[0].action).toBe("create-release");

    const pr38 = classifiedPr(38);
    const recovery = planReleaseSequence({
      pullRequests: [pr38],
      currentVersion: "0.3.0",
      tags: [
        { name: "v0.2.0", sha: "sha-published" },
        { name: "v0.3.0", sha: pr38.integratedSha },
      ],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
      baselineSha: "sha-published",
      isAncestor: (sha: string, base: string) =>
        base === "sha-published" && sha === "sha-older",
    });
    expect(recovery.releases).toHaveLength(1);
    expect(recovery.releases[0]).toMatchObject({
      recovery: true,
      version: "0.3.0",
      previousVersion: "0.2.0",
    });
  });

  it("recovers an orphan tag whose PR is not an ancestor of the published baseline", () => {
    const pr38 = classifiedPr(38);
    const plan = planReleaseSequence({
      pullRequests: [pr38],
      currentVersion: "0.3.0",
      tags: [
        { name: "v0.2.0", sha: "sha-published" },
        { name: "v0.3.0", sha: pr38.integratedSha },
      ],
      releases: [
        {
          tag_name: "v0.2.0",
          draft: false,
          prerelease: false,
          body: "",
        },
      ],
      processedPullRequests: [],
      baselineSha: "sha-published",
      isAncestor: (sha: string, base: string) =>
        base === "sha-published" && sha === "sha-older",
    });
    expect(plan.releases).toHaveLength(1);
    expect(plan.releases[0]).toMatchObject({
      recovery: true,
      version: "0.3.0",
      previousVersion: "0.2.0",
      integratedSha: pr38.integratedSha,
    });
    expect(plan.decisions[0].decision).toBe("recover-release");
    const baseline = determineStableBaseline({
      tags: [
        { name: "v0.2.0", sha: "sha-published" },
        { name: "v0.3.0", sha: pr38.integratedSha },
      ],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
      packageVersion: "0.2.0",
    });
    expect(baseline.baselineVersion).toBe("0.3.0");
    expect(baseline.publishedBaselineSha).toBe("sha-published");
    expect(
      isPullRequestProcessed(
        { number: 38, integratedSha: pr38.integratedSha },
        [],
        (sha: string, base: string) =>
          base === "sha-published" && sha === "sha-older",
        baseline.publishedBaselineSha,
      ),
    ).toBe(false);
  });

  it("orders pending PRs and orphan tag recovery from the published baseline without regression", () => {
    const pr36 = classifiedPr(36);
    const pr38 = classifiedPr(38);
    const plan = planReleaseSequence({
      pullRequests: [pr38, pr36],
      currentVersion: "0.2.0",
      regressionFloorVersion: "0.2.0",
      tags: [
        { name: "v0.2.0", sha: "sha-published" },
        { name: "v0.3.0", sha: pr38.integratedSha },
      ],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
      baselineSha: "sha-published",
      isAncestor: (sha: string, base: string) =>
        base === "sha-published" && sha === "sha-older",
    });
    expect(
      plan.releases.map((release: any) => ({
        version: release.version,
        previousVersion: release.previousVersion,
        recovery: Boolean(release.recovery),
        pr: release.pullRequests.map((pr: any) => pr.number),
      })),
    ).toEqual([
      {
        version: "0.2.1",
        previousVersion: "0.2.0",
        recovery: false,
        pr: [36],
      },
      {
        version: "0.3.0",
        previousVersion: "0.2.1",
        recovery: true,
        pr: [38],
      },
    ]);
    expect(plan.finalVersion).toBe("0.3.0");

    const autoRecovery = planReleaseSequence({
      pullRequests: [pr38],
      currentVersion: "0.2.0",
      regressionFloorVersion: "0.2.0",
      tags: [
        { name: "v0.2.0", sha: "sha-published" },
        { name: "v0.3.0", sha: pr38.integratedSha },
      ],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
      manualPullRequests: [36, 37, 38],
      includeManualReconciliation: false,
      baselineSha: "sha-published",
      isAncestor: (sha: string, base: string) =>
        base === "sha-published" && sha === "sha-older",
    });
    expect(autoRecovery.releases).toHaveLength(1);
    expect(autoRecovery.releases[0]).toMatchObject({
      version: "0.3.0",
      recovery: true,
    });
  });

  it("advances release target only across metadata/release test commits and never across runtime code", () => {
    const root = fs.mkdtempSync(
      path.join(os.tmpdir(), "meetstack-release-target-sha-"),
    );
    tempRoots.push(root);
    const git = (args: string[]) =>
      execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
      }).trim();
    git(["init", "-q"]);
    git(["config", "user.name", "Test"]);
    git(["config", "user.email", "test@example.com"]);
    fs.mkdirSync(path.join(root, "apps/api/src"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "apps/api/src/app.js"),
      "export const a = 1;\n",
    );
    git(["add", "."]);
    git(["commit", "-qm", "fix(api): runtime change"]);
    const integrated = git(["rev-parse", "HEAD"]);
    fs.mkdirSync(path.join(root, "docs/releases"), { recursive: true });
    fs.writeFileSync(path.join(root, "docs/releases/note.md"), "formatted\n");
    fs.mkdirSync(path.join(root, "packages/core/test"), { recursive: true });
    fs.writeFileSync(path.join(root, "packages/core/test/note.test.ts"), "");
    git(["add", "."]);
    git(["commit", "-qm", "ci(release): format generated metadata"]);
    const releaseCommit = git(["rev-parse", "HEAD"]);
    expect(resolveReleaseTargetSha(root, integrated, releaseCommit)).toBe(
      releaseCommit,
    );
    fs.writeFileSync(
      path.join(root, "apps/api/src/app.js"),
      "export const a = 2;\n",
    );
    git(["add", "."]);
    git(["commit", "-qm", "fix(api): later runtime change"]);
    const laterRuntime = git(["rev-parse", "HEAD"]);
    expect(resolveReleaseTargetSha(root, integrated, laterRuntime)).toBe(
      releaseCommit,
    );
    fs.writeFileSync(
      path.join(root, "apps/api/src/app.js"),
      "export const a = 3;\n",
    );
    git(["add", "."]);
    git(["commit", "-qm", "fix(api): another runtime change"]);
    const secondIntegrated = git(["rev-parse", "HEAD"]);
    fs.writeFileSync(path.join(root, "docs/releases/note.md"), "unformatted\n");
    git(["add", "."]);
    git(["commit", "-qm", "chore(release): sync metadata"]);
    fs.writeFileSync(
      path.join(root, "apps/api/src/app.js"),
      "export const a = 4;\n",
    );
    git(["add", "."]);
    git(["commit", "-qm", "fix(api): final runtime change"]);
    const finalRuntime = git(["rev-parse", "HEAD"]);
    expect(resolveReleaseTargetSha(root, secondIntegrated, finalRuntime)).toBe(
      secondIntegrated,
    );
  });

  it("uses a later metadata-only release target SHA while preserving the PR integrated SHA", () => {
    const pr = {
      ...classifiedPr(36),
      number: 43,
      integratedSha: "810ad6d".padEnd(40, "0"),
      releaseTargetSha: "619923c".padEnd(40, "0"),
    };
    const plan = planReleaseSequence({
      pullRequests: [pr],
      currentVersion: "0.2.3",
      tags: [{ name: "v0.2.3", sha: "sha-published" }],
      releases: [{ tag_name: "v0.2.3", draft: false, prerelease: false }],
    });
    expect(plan.releases).toHaveLength(1);
    expect(plan.releases[0]).toMatchObject({
      version: "0.2.4",
      tag: "v0.2.4",
      integratedSha: "619923c".padEnd(40, "0"),
    });
    const decision = plan.decisions.find((item: any) => item.number === 43);
    expect(decision).toMatchObject({
      integratedSha: "810ad6d".padEnd(40, "0"),
      publishedSha: "619923c".padEnd(40, "0"),
      decision: "release",
      releaseVersion: "0.2.4",
    });
  });

  it("filters open sync PR branches to the base repository", async () => {
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request() {
        return [
          {
            head: {
              ref: "release-sync/v999.0.0",
              repo: { full_name: "attacker/meetstack" },
            },
          },
          {
            head: {
              ref: "release-sync/v0.3.0",
              repo: { full_name: "waltenne/meetstack" },
            },
          },
          {
            head: {
              ref: "release-sync/not-semver",
              repo: { full_name: "waltenne/meetstack" },
            },
          },
        ];
      },
    };
    await expect(findOpenSyncPrBranch(client)).resolves.toBe(
      "release-sync/v0.3.0",
    );
  });

  it("skips superseded sync branches but retains unpublished metadata on reused branches", async () => {
    const entry = (version: string, integratedSha: string) => ({
      version,
      integratedSha,
      status: "published",
    });
    const v9 = entry("0.2.9", "sha-nine");
    const v10 = entry("0.2.10", "sha-ten");
    const main = { releases: [v10, v9] };
    expect(hasPendingSyncMetadata(main, { releases: [v9] })).toBe(false);
    expect(hasPendingSyncMetadata(main, { releases: [v9, v10] })).toBe(false);
    expect(
      hasPendingSyncMetadata(main, {
        releases: [v9, entry("0.2.11", "sha-eleven")],
      }),
    ).toBe(true);
    expect(
      hasPendingSyncMetadata(main, {
        releases: [entry("0.2.9", "different-sha")],
      }),
    ).toBe(true);
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request() {
        return ["0.2.9", "0.2.10"].map((version) => ({
          head: {
            ref: `release-sync/v${version}`,
            repo: { full_name: "waltenne/meetstack" },
          },
        }));
      },
    };
    await expect(
      findOpenSyncPrBranch(client, async (branch: string) =>
        branch.endsWith("0.2.9"),
      ),
    ).resolves.toBe("release-sync/v0.2.9");
    await expect(
      findOpenSyncPrBranch(client, async () => false),
    ).resolves.toBeNull();
  });

  it("sanitizes contributor metadata before release note rendering", () => {
    const structured = buildStructuredChanges({
      commits: [
        {
          sha: "abc1234",
          subject: "feat(ui): safe feature",
          body: "",
          author: 'Evil <img src=x onerror="alert(1)">',
          authorLogin: "",
        },
      ],
      bilingualFallback: true,
    });
    expect(JSON.stringify(structured.contributorDetails)).not.toContain("<img");
    expect(structured.contributorDetails[0].name).toContain("&lt;img");
  });

  it("detects published GitHub Releases whose marker metadata is missing from the local manifest", () => {
    const pr38 = classifiedPr(38);
    const marker = createReleaseMarker({
      version: "0.3.0",
      integratedSha: pr38.integratedSha,
      pullRequests: [pr38],
    });
    const repairs = findReleaseMetadataRepairs({
      releases: [
        {
          tag_name: "v0.3.0",
          draft: false,
          prerelease: false,
          body: `notes\n${marker}`,
        },
      ],
      manifest: {
        releases: [{ version: "0.2.0", status: "published" }],
      },
    });
    expect(repairs.get(38)).toMatchObject({
      number: 38,
      version: "0.3.0",
      integratedSha: pr38.integratedSha,
    });
    const noRepair = findReleaseMetadataRepairs({
      releases: [
        {
          tag_name: "v0.3.0",
          draft: false,
          prerelease: false,
          body: `notes\n${marker}`,
        },
      ],
      manifest: {
        releases: [
          {
            version: "0.3.0",
            status: "published",
            integratedSha: pr38.integratedSha,
          },
        ],
      },
    });
    expect(noRepair.size).toBe(0);
  });

  it("rejects regressive current versions and duplicate release versions", () => {
    const pr38 = classifiedPr(38);
    expect(() =>
      planReleaseSequence({
        pullRequests: [pr38],
        currentVersion: "0.2.0",
        tags: [{ name: "v0.2.0", sha: "sha" }],
      }),
    ).not.toThrow();
    expect(() =>
      planReleaseSequence({
        pullRequests: [pr38],
        currentVersion: "0.2.0",
        tags: [{ name: "v0.3.0", sha: "sha-newer" }],
      }),
    ).toThrow(/REGRESSIVE_VERSION|lower than the release baseline/);
    expect(() =>
      planReleaseSequence({
        pullRequests: [pr38],
        currentVersion: "not-a-version",
        tags: [],
      }),
    ).toThrow(/INVALID_STABLE_VERSION|expected stable/);
    expect(() =>
      planReleaseSequence({
        pullRequests: [pr38, pr38],
        currentVersion: "0.3.0",
        tags: [
          { name: "v0.2.0", sha: "sha-published" },
          { name: "v0.3.0", sha: pr38.integratedSha },
        ],
        releases: [],
      }),
    ).toThrow(/DUPLICATE_RELEASE_VERSION|duplicate/);
  });

  it("resolves integrated SHA for squash, merge commit, and rebase PRs", () => {
    const squash = resolveIntegratedSha({
      pullRequest: { number: 1, merge_commit_sha: "aaa" },
      isAncestor: () => true,
    });
    expect(squash).toBe("aaa");
    const rebase = resolveIntegratedSha({
      pullRequest: { number: 2, merge_commit_sha: null },
      timelineEvents: [{ event: "merged", commit_id: "bbb" }],
      isAncestor: () => true,
    });
    expect(rebase).toBe("bbb");
    const fallback = resolveIntegratedSha({
      pullRequest: { number: 3, merge_commit_sha: null },
      findCommitByPullRequest: () => "ccc",
      isAncestor: (sha: string) => sha === "ccc",
    });
    expect(fallback).toBe("ccc");
    expect(() =>
      resolveIntegratedSha({
        pullRequest: { number: 4 },
        isAncestor: () => false,
      }),
    ).toThrow(/Unable to resolve the commit integrated/);
  });

  it("records decisions in durable state and removes reconciled manual PRs", () => {
    const state = mergeReleaseState({
      state: {
        processedPullRequests: [],
        manualReconciliation: {
          pullRequests: [36, 37, 38],
          reason: "legacy",
        },
      },
      decisions: [
        {
          number: 36,
          integratedSha: "sha36",
          impact: "patch",
          decision: "release",
          releaseVersion: "0.2.1",
        },
        {
          number: 37,
          integratedSha: "sha37",
          impact: "none",
          decision: "no-release",
          releaseVersion: null,
        },
      ],
      now: "2026-12-17T00:00:00.000Z",
    });
    expect(state.processedPullRequests.map((item: any) => item.number)).toEqual(
      [36, 37],
    );
    expect(state.manualReconciliation.pullRequests).toEqual([38]);
    const noneDecision = state.processedPullRequests.find(
      (item: any) => item.number === 37,
    );
    expect(noneDecision).toMatchObject({
      decision: "no-release",
      impact: "none",
      releaseVersion: null,
    });
  });

  it("formats the Release Preview summary", () => {
    const pr38 = classifiedPr(38);
    const summary = buildPreviewSummary({
      pullRequest: pr38,
      currentVersion: "0.2.0",
    });
    expect(summary).toContain("Pull Request: #38");
    expect(summary).toContain("Current Version: v0.2.0");
    expect(summary).toContain("Commits: 2");
    expect(summary).toContain("Commit Types: chore, feat");
    expect(summary).toContain("Release Impact: MINOR");
    expect(summary).toContain("Estimated Version: v0.3.0");
    expect(summary).toContain("Release Eligible: YES");
    expect(summary).toContain("Breaking Changes: NO");

    const pr37 = classifiedPr(37);
    const summary37 = buildPreviewSummary({
      pullRequest: pr37,
      currentVersion: "0.2.0",
    });
    expect(summary37).toContain("Release Impact: NONE");
    expect(summary37).toContain("Release Eligible: NO");
  });
});

describe("GitHub API pagination, limits, and retry handling", () => {
  it("paginates PR commits across multiple pages", async () => {
    const pages = [
      prCommits(38, ["feat: one", "fix: two"]),
      prCommits(38, ["test: three"]),
    ];
    const requested: number[] = [];
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request(_method: string, endpoint: string, opts: any) {
        expect(endpoint).toContain("/pulls/38/commits");
        const page = Number(opts.query.page);
        requested.push(page);
        return pages[page - 1] || [];
      },
    };
    const commits = await fetchPullRequestCommits(client, 38, {
      perPage: 2,
      expectedCount: 3,
    });
    expect(commits).toHaveLength(3);
    expect(requested).toEqual([1, 2]);
  });

  it("fails safely when GitHub truncates PR commit listings or pages exceed the limit", async () => {
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request() {
        return prCommits(5, ["feat: one", "feat: two"]);
      },
    };
    await expect(
      fetchPullRequestCommits(client, 5, { perPage: 2, expectedCount: 4 }),
    ).rejects.toThrow(/pagination exceeded|TRUNCATED/);
    const shortClient = {
      owner: "waltenne",
      repo: "meetstack",
      async request() {
        return prCommits(6, ["feat: one"]);
      },
    };
    await expect(
      fetchPullRequestCommits(shortClient, 6, {
        perPage: 100,
        expectedCount: 3,
      }),
    ).rejects.toThrow(/TRUNCATED|returned 1/);
  });

  it("filters closed PRs to merged main PRs and orders by merge time", async () => {
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request(_method: string, _endpoint: string, opts: any) {
        if (opts.query.page > 1) return [];
        return [
          { ...makePr(2, "2026-12-17T10:00:00Z", "b"), merged_at: null },
          makePr(3, "2026-12-17T12:00:00Z", "c"),
          { ...makePr(4, "2026-12-17T11:00:00Z", "d"), base: { ref: "dev" } },
          makePr(1, "2026-12-16T12:00:00Z", "a"),
        ];
      },
    };
    const pulls = await fetchMergedPullRequests(client, { base: "main" });
    expect(pulls.map((pr: any) => pr.number)).toEqual([1, 3]);
  });

  it("retries transient GitHub API failures and surfaces permanent errors", async () => {
    let attempts = 0;
    const fetchImpl = async () => {
      attempts += 1;
      if (attempts < 3) return fakeResponse(503, { message: "unavailable" });
      return fakeResponse(200, { ok: true });
    };
    const client = createGitHubClient({
      owner: "waltenne",
      repo: "meetstack",
      token: "test-token",
      fetchImpl: fetchImpl as any,
      sleep: async () => {},
      retryDelayMs: 0,
    });
    const data = await client.request("GET", "/repos/waltenne/meetstack");
    expect(data).toEqual({ ok: true });
    expect(attempts).toBe(3);

    let secondaryAttempts = 0;
    const secondaryClient = createGitHubClient({
      owner: "waltenne",
      repo: "meetstack",
      fetchImpl: (async () => {
        secondaryAttempts += 1;
        if (secondaryAttempts === 1) {
          return fakeResponse(
            403,
            { message: "secondary rate limit" },
            { "retry-after": "0" },
          );
        }
        return fakeResponse(200, { ok: true });
      }) as any,
      sleep: async () => {},
      retryDelayMs: 0,
    });
    await expect(
      secondaryClient.request("GET", "/repos/waltenne/meetstack"),
    ).resolves.toEqual({ ok: true });
    expect(secondaryAttempts).toBe(2);

    const failing = createGitHubClient({
      owner: "waltenne",
      repo: "meetstack",
      fetchImpl: (async () => fakeResponse(500, { message: "boom" })) as any,
      sleep: async () => {},
      retryDelayMs: 0,
      maxRetries: 1,
    });
    await expect(failing.request("GET", "/repos/x/y")).rejects.toThrow(
      /GITHUB_API_ERROR|boom/,
    );
  });

  it("handles tag/release idempotency, partial publication, and conflicts via API", async () => {
    const calls: Array<{ method: string; endpoint: string; body?: any }> = [];
    let tagState: any = null;
    const releases: any[] = [];
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request(method: string, endpoint: string, opts: any = {}) {
        calls.push({ method, endpoint, body: opts.body });
        if (endpoint.includes("/git/ref/tags/")) {
          if (opts.allow404 && !tagState) return { status: 404, data: null };
          return tagState;
        }
        if (endpoint.includes("/git/refs")) {
          tagState = {
            data: {
              object: { sha: opts.body.sha, type: "commit" },
            },
          };
          return tagState.data;
        }
        if (endpoint.includes("/releases/tags/")) {
          const existing = releases.find((item) =>
            endpoint.endsWith(`/releases/tags/${item.tag_name}`),
          );
          if (!existing)
            return opts.allow404 ? { status: 404, data: null } : null;
          return { status: 200, data: existing };
        }
        if (endpoint.endsWith("/releases")) {
          const created = {
            tag_name: opts.body.tag_name,
            target_commitish: opts.body.target_commitish,
            body: opts.body.body,
            html_url:
              "https://github.com/waltenne/meetstack/releases/tag/v0.3.0",
          };
          releases.push(created);
          return created;
        }
        throw new Error(`Unexpected endpoint ${method} ${endpoint}`);
      },
    };
    const release = {
      version: "0.3.0",
      tag: "v0.3.0",
      integratedSha: PR_DEFINITIONS[38].sha,
      pullRequests: [classifiedPr(38)],
    };
    const tagResult = await ensureTag(client, {
      tag: "v0.3.0",
      sha: PR_DEFINITIONS[38].sha,
    });
    expect(tagResult.created).toBe(true);
    // Partial failure: tag exists, release does not; rerun recovers release.
    const releaseResult = await ensureGitHubRelease(client, {
      release,
      body: "Notes",
    });
    expect(releaseResult.created).toBe(true);
    expect(releases[0].body).toContain("meetstack-release-state");
    const secondRelease = await ensureGitHubRelease(client, {
      release,
      body: "Notes",
    });
    expect(secondRelease).toMatchObject({ created: false, idempotent: true });
    const secondTag = await ensureTag(client, {
      tag: "v0.3.0",
      sha: PR_DEFINITIONS[38].sha,
    });
    expect(secondTag.created).toBe(false);
    await expect(
      ensureTag(client, { tag: "v0.3.0", sha: "other-sha" }),
    ).rejects.toThrow(/TAG_CONFLICT|already exists/);

    // Existing release without a matching marker must abort.
    releases[0].body = "Legacy release body";
    await expect(
      ensureGitHubRelease(client, { release, body: "Notes" }),
    ).rejects.toThrow(/RELEASE_CONFLICT|without a matching/);
  });

  it("handles direct release payload without data wrapper on idempotent publish", async () => {
    const release = {
      version: "0.3.1",
      tag: "v0.3.1",
      integratedSha: PR_DEFINITIONS[38].sha,
      pullRequests: [classifiedPr(38)],
    };
    const releaseUrl =
      "https://github.com/waltenne/meetstack/releases/tag/v0.3.1";
    const marker = createReleaseMarker({
      version: release.version,
      integratedSha: release.integratedSha,
      pullRequests: release.pullRequests,
    });
    const client = {
      owner: "waltenne",
      repo: "meetstack",
      async request(method: string, endpoint: string) {
        if (method === "GET" && endpoint.includes("/releases/tags/")) {
          return {
            tag_name: release.tag,
            target_commitish: release.integratedSha,
            body: `Notes\n\n${marker}\n`,
            html_url: releaseUrl,
          };
        }
        throw new Error(`Unexpected endpoint ${method} ${endpoint}`);
      },
    };
    const result = await ensureGitHubRelease(client, {
      release,
      body: "Notes",
    });
    expect(result).toEqual({
      created: false,
      idempotent: true,
      url: releaseUrl,
    });
  });
});

describe("Automatic release documentation generation", () => {
  it("formats and indexes metadata prepared through the CLI", () => {
    const root = createRoot();
    const repository = path.resolve(import.meta.dirname, "../../..");
    fs.symlinkSync(
      path.join(repository, "node_modules"),
      path.join(root, "node_modules"),
      "dir",
    );
    const plan = planReleaseSequence({
      pullRequests: [classifiedPr(38)],
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
    });
    const planFile = path.join(root, "plan.json");
    fs.writeFileSync(planFile, JSON.stringify(plan));
    const output = execFileSync(
      process.execPath,
      [
        path.join(repository, "scripts/release/release-cli.mjs"),
        "prepare",
        "--root",
        root,
        "--plan-file",
        planFile,
        "--date",
        "2026-12-17",
      ],
      { encoding: "utf8" },
    );
    const summary = JSON.parse(output);
    expect(summary.plannedFiles).toContain(MANIFEST_PATH);
    execFileSync(
      path.join(repository, "node_modules/.bin/prettier"),
      ["--check", ...summary.plannedFiles],
      { cwd: root },
    );
    expect(
      validateReleaseDocs({
        root,
        version: "0.3.0",
        tag: "v0.3.0",
        checkCatalog: true,
        requireZeroPending: true,
      }).ok,
    ).toBe(true);
  });

  it("generates validated v0.3.0 docs for PR #38 without manual PR release notes, preserves #37 as NONE, and records SHAs", () => {
    const root = createRoot();
    const prs = [classifiedPr(37), classifiedPr(38)];
    const plan = planReleaseSequence({
      pullRequests: prs,
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
    });
    expect(plan.releases).toHaveLength(1);
    const prepared = preparePlannedReleases({
      root,
      plan,
      date: "2026-12-17",
      now: "2026-12-17T00:00:00.000Z",
    });
    expect(prepared.preparedReleases).toHaveLength(1);
    const release = prepared.preparedReleases[0];
    expect(release.version).toBe("0.3.0");
    expect(release.entry.translationPending).toEqual([]);
    expect(release.entry.integratedSha).toBe(PR_DEFINITIONS[38].sha);
    expect(release.entry.sourceRevision).toBe(PR_DEFINITIONS[38].sha);
    expect(release.entry.pullRequests).toEqual([
      {
        number: 38,
        mergedSha: PR_DEFINITIONS[38].sha,
        impact: "minor",
        contributors: ["rdenadai"],
      },
    ]);

    const enNotes = fs.readFileSync(
      path.join(root, "docs/published/en/release-notes-v0.3.0.md"),
      "utf8",
    );
    const ptNotes = fs.readFileSync(
      path.join(root, "docs/published/pt-BR/release-notes-v0.3.0.md"),
      "utf8",
    );
    expect(enNotes).toContain("## Overview");
    expect(enNotes).toContain("## New Features");
    expect(enNotes).toContain("add Spanish (es) UI catalog");
    expect(enNotes).toContain("## Maintenance");
    expect(enNotes).toContain(
      "[#38](https://github.com/waltenne/meetstack/pull/38)",
    );
    expect(enNotes).toContain("[@rdenadai](https://github.com/rdenadai)");
    expect(enNotes).toContain("## Contributors");
    expect(enNotes).toContain("## Full Changelog");
    expect(enNotes).not.toContain("Tradução pendente");
    expect(ptNotes).toContain("## Visão geral");
    expect(ptNotes).toContain("## Novas funcionalidades");
    expect(ptNotes).toContain("## Contribuidores");
    expect(ptNotes).not.toContain("_Tradução pendente");
    expect(enNotes).not.toContain("#37");

    const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
    expect(changelog).toContain("## [0.3.0] - 2026-12-17");
    expect(changelog).not.toContain("#37");
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    expect(manifest.releases[0].version).toBe("0.3.0");
    expect(manifest.releases[0].integratedSha).toBe(PR_DEFINITIONS[38].sha);
    const state = JSON.parse(
      fs.readFileSync(path.join(root, RELEASE_STATE_PATH), "utf8"),
    );
    expect(
      state.processedPullRequests
        .map((item: any) => item.number)
        .sort((a: number, b: number) => a - b),
    ).toEqual([37, 38]);
    const metadata = JSON.parse(
      fs.readFileSync(
        path.join(root, "docs/releases/v0.3.0/release-metadata.json"),
        "utf8",
      ),
    );
    expect(metadata.publishedCodeSha).toBe(PR_DEFINITIONS[38].sha);

    buildDocsIndex({ root, write: true });
    const validation = validateReleaseDocs({
      root,
      version: "0.3.0",
      tag: "v0.3.0",
      checkCatalog: true,
      requireZeroPending: true,
    });
    expect(validation.errors).toEqual([]);
    expect(validation.ok).toBe(true);
  });

  it("regenerates a syncOnly repair release when the local manifest entry is stale or mismatched", () => {
    const root = createRoot();
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    manifest.releases.unshift({
      version: "0.3.0",
      previousVersion: "0.2.0",
      releaseType: "stable",
      isPrerelease: false,
      status: "candidate",
      date: "2026-12-17",
      sourceRevision: "stale-sha",
      generatedAt: "2026-12-17T00:00:00.000Z",
      compareUrl:
        "https://github.com/waltenne/meetstack/compare/v0.2.0...v0.3.0",
      githubReleaseUrl:
        "https://github.com/waltenne/meetstack/releases/tag/v0.3.0",
      availableLanguages: [],
      documents: {},
      knownLimitations: { "pt-BR": [], en: [] },
      translationPending: [],
      changeCount: null,
      notesStatus: "versioned",
    });
    fs.writeFileSync(
      path.join(root, MANIFEST_PATH),
      JSON.stringify(manifest, null, 2) + "\n",
    );
    const pr38 = classifiedPr(38);
    const plan = {
      currentVersion: "0.2.0",
      finalVersion: "0.3.0",
      decisions: [
        {
          number: 38,
          integratedSha: pr38.integratedSha,
          impact: "minor",
          decision: "sync-repair",
          releaseVersion: "0.3.0",
        },
      ],
      releases: [
        {
          recovery: false,
          syncOnly: true,
          version: "0.3.0",
          tag: "v0.3.0",
          previousVersion: "0.2.0",
          impact: "minor",
          integratedSha: pr38.integratedSha,
          pullRequests: [pr38],
          decisions: [],
        },
      ],
    };
    const prepared = preparePlannedReleases({
      root,
      plan,
      date: "2026-12-17",
      now: "2026-12-17T00:00:00.000Z",
    });
    const repaired = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    ).releases.find((entry: any) => entry.version === "0.3.0");
    expect(repaired.status).toBe("published");
    expect(repaired.integratedSha).toBe(pr38.integratedSha);
    expect(prepared.preparedReleases[0].generated).toBe(true);
  });

  it("generates sequential v0.2.1 and v0.3.0 docs deterministically for pending PRs", () => {
    const root = createRoot();
    const prs = [classifiedPr(37), classifiedPr(38), classifiedPr(36)];
    const plan = planReleaseSequence({
      pullRequests: prs,
      currentVersion: "0.2.0",
      tags: ["v0.2.0"],
      releases: [{ tag_name: "v0.2.0", draft: false, prerelease: false }],
    });
    const prepared = preparePlannedReleases({
      root,
      plan,
      date: "2026-12-17",
      now: "2026-12-17T00:00:00.000Z",
    });
    expect(
      prepared.preparedReleases.map(
        (item: { version: string }) => item.version,
      ),
    ).toEqual(["0.2.1", "0.3.0"]);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    expect(manifest.releases.map((item: any) => item.version)).toEqual([
      "0.3.0",
      "0.2.1",
      "0.2.0",
    ]);
    expect(
      JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
        .version,
    ).toBe("0.3.0");
    buildDocsIndex({ root, write: true });
    for (const version of ["0.2.1", "0.3.0"]) {
      const validation = validateReleaseDocs({
        root,
        version,
        tag: `v${version}`,
        checkCatalog: true,
        requireZeroPending: true,
      });
      expect(validation.ok).toBe(true);
    }
    const dryRunRoot = createRoot();
    const dryRun = preparePlannedReleases({
      root: dryRunRoot,
      plan,
      date: "2026-12-17",
      dryRun: true,
      now: "2026-12-17T00:00:00.000Z",
    });
    expect(dryRun.plannedFiles).toEqual(prepared.plannedFiles);
    expect(dryRun.manifest.releases.map((item: any) => item.version)).toEqual([
      "0.3.0",
      "0.2.1",
      "0.2.0",
    ]);
    expect(
      JSON.parse(fs.readFileSync(path.join(dryRunRoot, "package.json"), "utf8"))
        .version,
    ).toBe("0.2.0");
    expect(
      fs.existsSync(
        path.join(dryRunRoot, "docs/releases/v0.3.0/release-notes.en.md"),
      ),
    ).toBe(false);
    const snapshot = {
      changelog: fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8"),
      manifest: fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
      notes: fs.readFileSync(
        path.join(root, "docs/published/en/release-notes-v0.3.0.md"),
        "utf8",
      ),
    };
    const second = preparePlannedReleases({
      root,
      plan: {
        ...plan,
        releases: [],
        decisions: plan.decisions,
      },
      date: "2026-12-17",
      now: "2026-12-17T00:00:00.000Z",
    });
    expect(second.preparedReleases).toHaveLength(0);
    expect(
      fs.readFileSync(
        path.join(root, "docs/published/en/release-notes-v0.3.0.md"),
        "utf8",
      ),
    ).toBe(snapshot.notes);
    expect(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")).toBe(
      snapshot.changelog,
    );
  });
});

describe("Workflow contract tests", () => {
  const root = path.resolve(__dirname, "../../..");
  const readWorkflow = (name: string) =>
    fs.readFileSync(path.join(root, ".github/workflows", name), "utf8");

  it("release.yml is PR-merge oriented, serialized without cancelling active work, and least-privilege", () => {
    const workflow = readWorkflow("release.yml");
    expect(workflow).toMatch(/push:\s*\n\s*branches:\s*\["main"\]/);
    expect(workflow).toMatch(/workflow_dispatch:/);
    expect(workflow).toMatch(/schedule:/);
    expect(workflow).not.toMatch(/^\s*pull_request:/m);
    expect(workflow).toMatch(/group:\s*release-main/);
    expect(workflow).toMatch(/cancel-in-progress:\s*false/);
    expect(workflow).toContain("plan:");
    expect(workflow).toContain("ci-gate:");
    expect(workflow).toContain("security-gate:");
    expect(workflow).toContain("publish-release:");
    expect(workflow).toContain("force_full: true");
    expect(workflow).toContain("--dispatch-ci");
    expect(workflow).not.toContain("RELEASE_AUTOMATION_TOKEN");
    expect(workflow).not.toMatch(
      /contents:\s*write[\s\S]{0,200}pull_request_target/,
    );
    expect(workflow).toMatch(/security-events:\s*write/);
    expect(workflow).toMatch(/pull-requests:\s*read/);
    expect(workflow).toMatch(/issues:\s*read/);
  });

  it("CI runs Release Preview on pull requests without publishing", () => {
    const workflow = readWorkflow("ci.yml");
    expect(workflow).toContain("release-preview:");
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("release-cli.mjs preview");
    expect(workflow).toContain("GITHUB_STEP_SUMMARY");
    expect(workflow).toContain("Conventional Commits");
    expect(workflow).not.toMatch(/contents:\s*write/);
    expect(workflow).not.toMatch(/release-cli\.mjs execute/);
    expect(workflow).not.toContain("RELEASE_AUTOMATION_TOKEN");
  });

  it("reusable workflows support exact SHA validation and security gates are callable", () => {
    const ci = readWorkflow("ci-reusable.yml");
    expect(ci).toContain("workflow_call:");
    expect(ci).toContain("force_full:");
    expect(ci).toContain("build_version:");
    expect(ci).toContain("ref: ${{ inputs.ref || github.sha }}");
    expect(ci).toContain("REQUESTED_REF");
    const security = readWorkflow("security.yml");
    expect(security).toContain("workflow_call:");
    expect(security).toContain("force_full:");
    expect(security).toContain("build_version:");
    expect(security).toContain("ref: ${{ inputs.ref || github.sha }}");
    expect(security).not.toContain("cancel-in-progress: true");
    expect(security).not.toContain("concurrency:");
    expect(security).toContain("pnpm audit --prod --audit-level=high");
    expect(security).toContain("gitleaks/gitleaks-action@");
  });

  it("all external GitHub Actions are pinned to full commit SHAs", () => {
    for (const file of [
      "ci.yml",
      "ci-reusable.yml",
      "release.yml",
      "release-plan.yml",
      "security.yml",
    ]) {
      const content = readWorkflow(file);
      const uses = [...content.matchAll(/uses:\s*([^\s#]+)/g)].map(
        (match) => match[1],
      );
      for (const action of uses) {
        if (action.startsWith("./")) continue;
        expect(action, `${file}: ${action}`).toMatch(/@[0-9a-f]{40}$/);
      }
    }
  });

  it("release-plan.yml is read-only and never publishes", () => {
    const workflow = readWorkflow("release-plan.yml");
    expect(workflow).toContain("plan --mode");
    expect(workflow).toContain("prepare");
    expect(workflow).toContain("--dry-run");
    expect(workflow).not.toMatch(/contents:\s*write/);
    expect(workflow).not.toMatch(/release-cli\.mjs execute/);
  });
});
