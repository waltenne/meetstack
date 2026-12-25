import { describe, expect, it } from "vitest";
import {
  ReleaseValidationError,
  compareSemver,
  computeReleasePlan,
  detectBumpFromCommits,
  extractChangelogSection,
  findLatestStableTag,
  parseSemver,
} from "../../../scripts/release-semver.mjs";

describe("Release SemVer Engine", () => {
  it("parses valid SemVer 2.0.0 strings and rejects malformed ones", () => {
    expect(parseSemver("0.1.0")).toMatchObject({
      major: 0,
      minor: 1,
      patch: 0,
      isPrerelease: false,
    });
    expect(parseSemver("v1.2.3-rc.1")).toMatchObject({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: ["rc", "1"],
      isPrerelease: true,
    });

    expect(parseSemver("0.1")).toBeNull();
    expect(parseSemver("v01.0.0")).toBeNull();
    expect(parseSemver("1.0.0-")).toBeNull();
    expect(parseSemver("1.0.0-alpha..1")).toBeNull();
    expect(parseSemver("not-a-version")).toBeNull();
  });

  it("compares stable and pre-release versions per SemVer 2.0.0 precedence", () => {
    expect(compareSemver("0.1.0", "0.2.0")).toBe(-1);
    expect(compareSemver("1.0.0-alpha.1", "1.0.0-alpha.2")).toBe(-1);
    expect(compareSemver("1.0.0-alpha.2", "1.0.0-beta.1")).toBe(-1);
    expect(compareSemver("1.0.0-rc.1", "1.0.0")).toBe(-1);
    expect(compareSemver("1.0.0", "1.0.0")).toBe(0);
    expect(compareSemver("2.0.0", "1.9.9")).toBe(1);
  });

  it("ignores pre-release tags when computing the stable release baseline", () => {
    const tags = ["v0.1.0-rc.1", "v0.1.0", "v0.2.0-alpha.1", "v0.2.0-beta.2"];
    expect(findLatestStableTag(tags)).toBe("v0.1.0");

    const plan = computeReleasePlan({
      packageVersion: "0.1.0",
      tags,
      headSha: "abc123",
      commitsSinceLastTag: ["fix(api): prevent race condition"],
    });
    expect(plan.shouldRelease).toBe(true);
    expect(plan.tag).toBe("v0.1.1");
    expect(plan.version).toBe("0.1.1");
  });

  it("bootstraps initial v0.1.0 release from package.json when no stable tags exist", () => {
    const plan = computeReleasePlan({
      packageVersion: "0.1.0",
      tags: [],
      headSha: "sha-010",
      commitsSinceLastTag: [],
      changelogContent:
        "# Changelog\n\n## [0.1.0] - 2026-12-08\n\n### Added\n- Initial release\n",
    });

    expect(plan.shouldRelease).toBe(true);
    expect(plan.tag).toBe("v0.1.0");
    expect(plan.hasNotes).toBe(true);
    expect(plan.notes).toContain("Initial release");
  });

  it("bumps MAJOR for breaking changes including during 0.x", () => {
    expect(detectBumpFromCommits(["feat!: breaking API change in 0.x"])).toBe(
      "major",
    );
    expect(
      detectBumpFromCommits(["feat: new feature\n\nBREAKING CHANGE: drop old"]),
    ).toBe("major");
    expect(detectBumpFromCommits(["docs!: remove legacy guide"])).toBe("major");

    const plan = computeReleasePlan({
      packageVersion: "0.2.0",
      tags: ["v0.2.0"],
      headSha: "sha-100",
      commitsSinceLastTag: ["feat!: breaking change during 0.x"],
    });
    expect(plan.shouldRelease).toBe(true);
    expect(plan.tag).toBe("v1.0.0");
  });

  it("applies patch to fix/perf/revert and NONE to other non-breaking types", () => {
    expect(detectBumpFromCommits(["fix(api): bug"])).toBe("patch");
    expect(detectBumpFromCommits(["perf(web): faster"])).toBe("patch");
    expect(detectBumpFromCommits(["refactor(core): reorganize"])).toBeNull();
    expect(detectBumpFromCommits(["revert: undo change"])).toBe("patch");
    expect(
      detectBumpFromCommits(["docs: guide", "ci: workflow", "test: add"]),
    ).toBeNull();
  });

  it("skips release when only non-releasable commits exist", () => {
    const plan = computeReleasePlan({
      packageVersion: "0.1.0",
      tags: ["v0.1.0"],
      headSha: "sha-docs",
      commitsSinceLastTag: ["docs: update readme", "chore(ci): tidy workflow"],
    });
    expect(plan.shouldRelease).toBe(false);
    expect(plan.idempotent).toBe(false);
  });

  it("is idempotent when re-run on a commit already tagged with the target version", () => {
    const plan = computeReleasePlan({
      packageVersion: "0.1.0",
      tags: ["v0.1.0"],
      tagCommitMap: { "v0.1.0": "same-sha" },
      headSha: "same-sha",
      commitsSinceLastTag: [],
      explicitVersion: "0.1.0",
    });
    expect(plan.shouldRelease).toBe(false);
    expect(plan.idempotent).toBe(true);
    expect(plan.tag).toBe("v0.1.0");
  });

  it("rejects regressive versions, invalid inputs, and tag SHA conflicts", () => {
    expect(() =>
      computeReleasePlan({
        packageVersion: "0.1.0",
        tags: ["v0.2.0"],
        headSha: "sha-regressive",
        commitsSinceLastTag: [],
      }),
    ).toThrow(ReleaseValidationError);

    expect(() =>
      computeReleasePlan({
        packageVersion: "0.2.0",
        tags: ["v0.2.0"],
        headSha: "sha-new",
        commitsSinceLastTag: [],
        explicitVersion: "0.1.9",
      }),
    ).toThrow(ReleaseValidationError);

    expect(() =>
      computeReleasePlan({
        packageVersion: "0.2.0",
        tags: ["v0.2.0"],
        tagCommitMap: { "v0.2.0": "sha-old" },
        headSha: "sha-different",
        commitsSinceLastTag: [],
        explicitVersion: "0.2.0",
      }),
    ).toThrow(ReleaseValidationError);

    expect(() =>
      computeReleasePlan({
        packageVersion: "0.2.0",
        tags: ["v0.2.0"],
        headSha: "sha-bad",
        commitsSinceLastTag: [],
        explicitVersion: "invalid-ver",
      }),
    ).toThrow(ReleaseValidationError);

    expect(() =>
      computeReleasePlan({
        packageVersion: "0.2.0",
        tags: ["v0.2.0"],
        headSha: "sha-pre",
        commitsSinceLastTag: [],
        explicitVersion: "0.3.0-rc.1",
      }),
    ).toThrow(ReleaseValidationError);
  });

  it("extracts exact CHANGELOG.md section without leaking adjacent releases", () => {
    const changelog = [
      "# Changelog",
      "",
      "## [0.2.0] - 2026-12-20",
      "### Added",
      "- Feature B",
      "",
      "## [0.1.0] - 2026-12-08",
      "### Added",
      "- Feature A",
    ].join("\n");

    const notes020 = extractChangelogSection(changelog, "0.2.0");
    expect(notes020).toContain("Feature B");
    expect(notes020).not.toContain("Feature A");

    const notes010 = extractChangelogSection(changelog, "0.1.0");
    expect(notes010).toContain("Feature A");
    expect(notes010).not.toContain("Feature B");
  });
});
