#!/usr/bin/env node
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyCommitMessage,
  classifyCommits,
  nextVersionFromImpact,
  computeOciTags,
  validateVersionConsistency,
  evaluateReleasePublicationGate,
} from "./commit-policy.mjs";
import {
  compareSemver,
  findLatestStableTag,
  parseSemver,
} from "../release-semver.mjs";
import {
  createReleaseMarker,
  parseReleaseMarker,
} from "./release-lifecycle.mjs";

describe("Release Engine 2.0 — Uniform SemVer 2.0.0 Policy (Amendment)", () => {
  it("mandatory version matrix (0.3.8, 0.4.0, 1.2.3)", () => {
    const cases = [
      ["0.3.8", ["fix(api): handle null"], "patch", "0.3.9"],
      ["0.3.8", ["feat(api): add route"], "minor", "0.4.0"],
      [
        "0.3.8",
        ["feat(api): change schema\n\nBREAKING CHANGE: removed legacy field"],
        "major",
        "1.0.0",
      ],
      ["0.4.0", ["fix(api): prevent null dereference"], "patch", "0.4.1"],
      ["0.4.0", ["perf(db): add composite index"], "patch", "0.4.1"],
      ["0.4.0", ["feat(observability): expose /metrics"], "minor", "0.5.0"],
      ["0.4.0", ["feat(api)!: drop legacy endpoint"], "major", "1.0.0"],
      ["0.4.0", ["fix(auth)!: require strict token"], "major", "1.0.0"],
      ["0.4.0", ["refactor(storage)!: change key layout"], "major", "1.0.0"],
      [
        "0.4.0",
        [
          "fix(ui): align button",
          "feat(api): add probe",
          "perf(db)!: change connection pool contract",
        ],
        "major",
        "1.0.0",
      ],
      [
        "0.4.0",
        ["docs: update guide", "ci: cache pnpm", "test: add unit test"],
        "none",
        "0.4.0",
      ],
      ["1.2.3", ["fix(api): bugfix"], "patch", "1.2.4"],
      ["1.2.3", ["feat(api): new capability"], "minor", "1.3.0"],
      [
        "1.2.3",
        ["chore(api): drop v1\n\nBREAKING CHANGE: v1 removed"],
        "major",
        "2.0.0",
      ],
    ];

    for (const [current, commits, expectedImpact, expectedNext] of cases) {
      const res = classifyCommits(commits);
      assert.equal(
        res.impact,
        expectedImpact,
        `impact mismatch for ${current} + ${commits.join(", ")}`,
      );
      assert.equal(
        nextVersionFromImpact(current, res.impact),
        expectedNext,
        `nextVersion mismatch for ${current} + ${commits.join(", ")}`,
      );
    }
  });

  it("blocks first stable 1.0.0 publication without approval without downgrading MAJOR", () => {
    const res = classifyCommits(["feat(api)!: breaking contract change"]);
    const next = nextVersionFromImpact("0.4.0", res.impact);
    assert.equal(res.impact, "major");
    assert.equal(next, "1.0.0");

    const blocked = evaluateReleasePublicationGate({
      currentVersion: "0.4.0",
      nextVersion: next,
      impact: res.impact,
      channel: "stable",
      breakingChanges: res.breakingChanges,
      maintainerMajorApproval: false,
    });
    assert.equal(blocked.nextVersion, "1.0.0");
    assert.equal(blocked.impact, "major");
    assert.equal(blocked.requiresApproval, true);
    assert.equal(blocked.publishEligible, false);
    assert.equal(blocked.prereleaseAllowed, true);
    assert.match(blocked.blockReason, /explicit maintainer approval/i);
  });

  it("allows 1.0.0 stable publication after explicit maintainer approval", () => {
    const approved = evaluateReleasePublicationGate({
      currentVersion: "0.4.0",
      nextVersion: "1.0.0",
      impact: "major",
      channel: "stable",
      breakingChanges: [{ sha: "abc", note: "breaking" }],
      maintainerMajorApproval: true,
    });
    assert.equal(approved.nextVersion, "1.0.0");
    assert.equal(approved.requiresApproval, true);
    assert.equal(approved.publishEligible, true);
    assert.equal(approved.blockReason, null);
  });

  it("computes MAJOR, MINOR, and PATCH prereleases and promotes to stable", () => {
    const majorAlpha = nextVersionFromImpact("0.4.0", "major", {
      channel: "alpha",
    });
    assert.equal(majorAlpha, "1.0.0-alpha.1");
    assert.deepEqual(computeOciTags(majorAlpha, "ce9d6fd53e"), [
      "1.0.0-alpha.1",
      "alpha",
      "sha-ce9d6fd",
    ]);

    const majorGate = evaluateReleasePublicationGate({
      currentVersion: "0.4.0",
      nextVersion: majorAlpha,
      impact: "major",
      channel: "alpha",
      maintainerMajorApproval: false,
    });
    assert.equal(majorGate.publishEligible, true);

    const minorBeta = nextVersionFromImpact("0.4.0", "minor", {
      channel: "beta",
    });
    assert.equal(minorBeta, "0.5.0-beta.1");

    const patchRc = nextVersionFromImpact("0.4.0", "patch", { channel: "rc" });
    assert.equal(patchRc, "0.4.1-rc.1");

    assert.equal(
      nextVersionFromImpact(patchRc, "none", { channel: "stable" }),
      "0.4.1",
    );
    assert.throws(
      () => nextVersionFromImpact("0.5.0-rc.1", "patch", { channel: "alpha" }),
      { code: "PRERELEASE_REGRESSION" },
    );
  });

  it("detects breaking changes regardless of commit type and prevents silent downgrade", () => {
    for (const msg of [
      "feat(api)!: breaking",
      "fix(auth)!: breaking",
      "refactor(storage)!: breaking",
      "perf(db)!: breaking",
      "chore(config)!: breaking",
      "docs(api)!: breaking",
    ]) {
      const parsed = classifyCommitMessage(msg);
      assert.equal(parsed.breaking, true, msg);
      assert.equal(parsed.impact, "major", msg);
      assert.equal(nextVersionFromImpact("0.4.8", parsed.impact), "1.0.0", msg);
    }
  });

  it("robust multi-digit SemVer arithmetic and ordering (no 9/10/99 caps)", () => {
    const arithmeticCases = [
      ["0.3.9", "patch", "stable", "0.3.10"],
      ["0.9.0", "minor", "stable", "0.10.0"],
      ["1.9.9", "patch", "stable", "1.9.10"],
      ["1.9.9", "minor", "stable", "1.10.0"],
      ["1.11.55", "patch", "stable", "1.11.56"],
      ["1.11.99", "patch", "stable", "1.11.100"],
      ["1.99.0", "minor", "stable", "1.100.0"],
      ["9.99.99", "major", "stable", "10.0.0"],
      ["99.0.0", "major", "stable", "100.0.0"],
      ["1.11.0-rc.9", "patch", "rc", "1.11.0-rc.10"],
    ];

    for (const [current, impact, channel, expected] of arithmeticCases) {
      assert.equal(
        nextVersionFromImpact(current, impact, { channel }),
        expected,
        `${current} + ${impact} (${channel}) -> ${expected}`,
      );
    }

    assert.equal(compareSemver("v1.9.0", "v1.10.0"), -1);
    assert.equal(compareSemver("v1.11.9", "v1.11.55"), -1);
    assert.equal(compareSemver("v1.11.0-rc.9", "v1.11.0-rc.10"), -1);
    assert.equal(compareSemver("v1.11.0-rc.10", "v1.11.0"), -1);

    assert.equal(
      findLatestStableTag([
        "v1.9.0",
        "v1.10.0",
        "v1.11.9",
        "v1.11.55",
        "v1.11.100",
      ]),
      "v1.11.100",
    );
    assert.deepEqual(computeOciTags("1.11.100", "abcdef1234"), [
      "1.11.100",
      "1.11",
      "stable",
      "latest",
      "sha-abcdef1",
    ]);
    assert.deepEqual(computeOciTags("1.11.0-rc.10", "abcdef1234"), [
      "1.11.0-rc.10",
      "rc",
      "sha-abcdef1",
    ]);
  });

  it("SemVer ordering, missing/invalid tags, reverts, idempotency & OCI consistency", () => {
    assert.equal(compareSemver("v0.3.10", "v0.3.9"), 1);
    assert.equal(
      findLatestStableTag(["v0.3.9", "v0.3.10", "v0.3.2"]),
      "v0.3.10",
    );
    assert.equal(findLatestStableTag([]), null);
    assert.equal(parseSemver("invalid"), null);

    assert.equal(
      classifyCommitMessage("revert: undo bad change").impact,
      "patch",
    );

    const marker = createReleaseMarker({
      version: "0.4.0",
      integratedSha: "7f1a2c9",
      pullRequests: [{ number: 87, integratedSha: "7f1a2c9", impact: "minor" }],
    });
    assert.equal(parseReleaseMarker(marker).version, "0.4.0");

    assert.equal(
      validateVersionConsistency({
        releaseVersion: "v0.4.0",
        appVersion: "0.3.8",
        ociVersion: "0.4.0",
      }).consistent,
      false,
    );
  });
});
