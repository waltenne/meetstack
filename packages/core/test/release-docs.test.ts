import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  MANIFEST_PATH,
  RELEASE_INDEX_PATH,
  buildStructuredChanges,
  classifyVersionChange,
  generateReleaseDocs,
  parsePullRequestMetadata,
  planReleaseDocs,
  renderReleaseIndexTable,
  sha256,
  updateChangelogContent,
  updateReleaseIndexContent,
  validateTargetVersion,
} from "../../../scripts/release/generate-release-docs.mjs";
import { validateReleaseDocs } from "../../../scripts/release/validate-release-docs.mjs";
import { syncReleasePublication } from "../../../scripts/release/sync-release-publication.mjs";
import { buildDocsIndex } from "../../../scripts/build-docs-index.mjs";

interface FixtureCommit {
  sha: string;
  subject: string;
  body: string;
  author: string;
}

interface FixturePullRequest {
  number: number;
  title: string;
  body: string;
  labels: string[];
  url?: string;
  mergeCommit: string;
}

interface ReleaseFixtureOptions {
  version: string;
  previousVersion?: string | null;
  date?: string;
  releaseType?: "stable" | "prerelease";
  commits?: FixtureCommit[];
  pullRequests?: FixturePullRequest[];
  knownLimitations?: {
    "pt-BR": string[];
    en: string[];
  };
}

const tempRoots: string[] = [];

function createRoot({ packageVersion = "0.0.0", changelogExtra = "" } = {}) {
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), "meetstack-release-docs-"),
  );
  tempRoots.push(root);
  fs.mkdirSync(path.join(root, "apps/api"), { recursive: true });
  fs.mkdirSync(path.join(root, "apps/web"), { recursive: true });
  fs.mkdirSync(path.join(root, "packages/core"), { recursive: true });
  fs.mkdirSync(path.join(root, "docs/releases"), { recursive: true });
  fs.mkdirSync(path.join(root, "docs/published/en"), { recursive: true });
  fs.mkdirSync(path.join(root, "docs/published/pt-BR"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify(
      { name: "meetstack-monorepo", version: packageVersion, private: true },
      null,
      2,
    ) + "\n",
  );
  for (const relative of ["apps/api/package.json", "apps/web/package.json"]) {
    fs.writeFileSync(
      path.join(root, relative),
      JSON.stringify(
        { name: relative, version: packageVersion, private: true },
        null,
        2,
      ) + "\n",
    );
  }
  fs.writeFileSync(
    path.join(root, "packages/core/package.json"),
    JSON.stringify(
      { name: "@meetstack/core", version: "0.1.0", private: true },
      null,
      2,
    ) + "\n",
  );
  fs.writeFileSync(
    path.join(root, "CHANGELOG.md"),
    `# Changelog\n\nAll notable changes.\n\n${changelogExtra}`,
  );
  for (const file of ["README.md", "README.pt-BR.md"]) {
    fs.writeFileSync(
      path.join(root, file),
      `# MeetStack\n\n<!-- release-current:start -->\nplaceholder\n<!-- release-current:end -->\n`,
    );
  }
  fs.writeFileSync(
    path.join(root, RELEASE_INDEX_PATH),
    `# MeetStack Releases\n\n## Estado atual\n\n<!-- release-index:start -->\nplaceholder\n<!-- release-index:end -->\n`,
  );
  return root;
}

function fixtureFor({
  version,
  previousVersion = null,
  date = "2026-12-20",
  releaseType = "stable",
  commits = [],
  pullRequests = [],
  knownLimitations = {
    "pt-BR": ["Limitação conhecida de teste."],
    en: ["Known test limitation."],
  },
}: ReleaseFixtureOptions) {
  return {
    version,
    previousVersion,
    releaseType,
    date,
    baseRevision: "1111111111111111111111111111111111111111",
    commits,
    pullRequests,
    knownLimitations,
  };
}

const bilingualPrBody = `## Summary

Test PR.

## Release Notes

**PT-BR:** Adiciona painel de aparência com pré-visualização.

**EN:** Adds an appearance panel with live preview.

- [ ] Internal-only change

### Breaking Changes

**PT-BR:** Remove a opção legada de tema.

**EN:** Removes the legacy theme option.

### Migrations

**PT-BR:** Aplique a migração 0012 antes de iniciar.

**EN:** Apply migration 0012 before startup.

### Deprecations

**PT-BR:** Deprecia o campo antigo de cor.

**EN:** Deprecates the legacy color field.

### Known Limitations

**PT-BR:** O preview usa dados ilustrativos.

**EN:** Preview uses illustrative data.`;

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("Release documentation generator", () => {
  it("generates first release docs in PT-BR and EN with manifest and portal inclusion", () => {
    const root = createRoot();
    const pr = {
      number: 42,
      title: "feat(ui): add appearance studio",
      body: bilingualPrBody,
      labels: ["ui", "feature"],
      url: "https://github.com/waltenne/meetstack/pull/42",
      mergeCommit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    };
    const result = generateReleaseDocs({
      root,
      version: "0.1.0",
      releaseType: "stable",
      fixture: fixtureFor({
        version: "0.1.0",
        commits: [
          {
            sha: pr.mergeCommit,
            subject: pr.title,
            body: "",
            author: "Test Contributor",
          },
        ],
        pullRequests: [pr],
      }),
    });
    expect(result.status).toBe("prepared");
    expect(result.summary.changeCount).toBeGreaterThan(0);
    expect(result.summary.translationPending).toBe(0);
    expect(result.summary.files).toContain(
      "docs/releases/v0.1.0/release-notes.en.md",
    );
    expect(result.summary.files).toContain(
      "docs/releases/v0.1.0/release-notes.pt-BR.md",
    );
    expect(result.summary.files).toContain(
      "docs/published/en/release-notes-v0.1.0.md",
    );
    expect(result.summary.files).toContain(
      "docs/published/pt-BR/release-notes-v0.1.0.md",
    );
    const enDoc = fs.readFileSync(
      path.join(root, "docs/published/en/release-notes-v0.1.0.md"),
      "utf8",
    );
    const ptDoc = fs.readFileSync(
      path.join(root, "docs/published/pt-BR/release-notes-v0.1.0.md"),
      "utf8",
    );
    expect(enDoc).toContain("Adds an appearance panel with live preview.");
    expect(ptDoc).toContain(
      "Adiciona painel de aparência com pré-visualização.",
    );
    expect(enDoc).toContain("## Breaking Changes");
    expect(ptDoc).toContain("## Mudanças incompatíveis");
    expect(enDoc).toContain("## Migrations");
    expect(ptDoc).toContain("## Migrações");
    expect(enDoc).toContain("## Known Limitations");
    expect(ptDoc).toContain("## Limitações conhecidas");
    expect(enDoc).not.toContain("Publication status");
    expect(enDoc).not.toContain("Published");
    expect(enDoc).toContain("pull/42");
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    expect(manifest.releases).toHaveLength(1);
    expect(manifest.releases[0].version).toBe("0.1.0");
    expect(manifest.releases[0].previousVersion).toBeNull();
    expect(manifest.releases[0].documents.en.checksum).toBe(sha256(enDoc));
    expect(manifest.releases[0].documents["pt-BR"].checksum).toBe(
      sha256(ptDoc),
    );
    const rootPkg = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    );
    expect(rootPkg.version).toBe("0.1.0");
    const apiPkg = JSON.parse(
      fs.readFileSync(path.join(root, "apps/api/package.json"), "utf8"),
    );
    expect(apiPkg.version).toBe("0.1.0");
    const corePkg = JSON.parse(
      fs.readFileSync(path.join(root, "packages/core/package.json"), "utf8"),
    );
    expect(corePkg.version).toBe("0.1.0");
    const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
    expect(changelog).toContain("## [0.1.0] - 2026-12-20");
    expect(changelog).toContain(
      "[Full release notes](docs/releases/v0.1.0/release-notes.en.md)",
    );
    expect(fs.readFileSync(path.join(root, "README.md"), "utf8")).toContain(
      "v0.1.0",
    );
    expect(
      fs.readFileSync(path.join(root, "docs/releases/README.md"), "utf8"),
    ).toContain("v0.1.0/release-notes.en.md");

    const built = buildDocsIndex({ root, write: true });
    const releaseRecords = built.catalog.filter(
      (entry: { category?: string; locale?: string; release?: unknown }) =>
        entry.category === "whats-new" && entry.release,
    );
    expect(
      releaseRecords.map((entry: { locale: string }) => entry.locale).sort(),
    ).toEqual(["en", "pt-BR"]);
    for (const record of releaseRecords) {
      expect(record.release.version).toBe("0.1.0");
      expect(record.release.status).toBe("prepared");
      expect(record.release.isPrerelease).toBe(false);
      expect(record.headings.some((heading: any) => heading.level === 2)).toBe(
        true,
      );
    }
    const validation = validateReleaseDocs({ root, checkCatalog: true });
    expect(validation.errors).toEqual([]);
    expect(validation.ok).toBe(true);
  });

  it("classifies patch, minor, major, hotfix and prerelease versions", () => {
    expect(validateTargetVersion("0.2.0", "stable").version).toBe("0.2.0");
    expect(validateTargetVersion("0.2.0-rc.1", "prerelease").isPrerelease).toBe(
      true,
    );
    expect(() => validateTargetVersion("0.2", "stable")).toThrow();
    expect(() => validateTargetVersion("0.2.0-rc.1", "stable")).toThrow();
    expect(() => validateTargetVersion("0.2.0", "prerelease")).toThrow();

    expect(classifyVersionChange("0.2.0", "0.2.1").bump).toBe("patch");
    expect(classifyVersionChange("0.2.0", "0.3.0").bump).toBe("minor");
    expect(classifyVersionChange("0.9.0", "1.0.0").bump).toBe("major");
    expect(classifyVersionChange("0.2.0", "0.3.0-rc.1")).toMatchObject({
      base: "prerelease",
      bump: "minor",
      isPrerelease: true,
    });
    expect(classifyVersionChange("0.3.0-rc.0", "0.3.0-rc.1")).toMatchObject({
      base: "prerelease",
      bump: "prerelease",
      isPrerelease: true,
    });
    expect(() => classifyVersionChange("0.2.0", "0.2.0")).toThrow();
  });

  it("generates prerelease docs with explicit prerelease status and maturity", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.3.0-rc.1",
      previousVersion: "0.2.0",
      releaseType: "prerelease",
      commits: [
        {
          sha: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          subject: "feat(core): preview feature",
          body: "MIGRATION: Add preview flag",
          author: "Test",
        },
      ],
    });
    const result = generateReleaseDocs({
      root,
      version: "0.3.0-rc.1",
      releaseType: "prerelease",
      fixture,
    });
    expect(result.entry.isPrerelease).toBe(true);
    expect(result.entry.releaseType).toBe("prerelease");
    const enDoc = fs.readFileSync(
      path.join(root, "docs/published/en/release-notes-v0.3.0-rc.1.md"),
      "utf8",
    );
    expect(enDoc).toMatch(/maturity: prerelease/);
    expect(enDoc).toContain("pre-release");
    expect(result.summary.translationPending).toBeGreaterThan(0);
    const validation = validateReleaseDocs({ root, checkCatalog: false });
    expect(validation.ok).toBe(true);
    expect(validation.warnings.length).toBeGreaterThan(0);
    expect(
      validateReleaseDocs({
        root,
        checkCatalog: false,
        requireZeroPending: true,
      }).ok,
    ).toBe(false);
  });

  it("classifies conventional commits, labels, breaking changes, migrations and skips internal work", () => {
    const prBody = bilingualPrBody;
    const metadata = parsePullRequestMetadata(prBody);
    expect(metadata.releaseNotes["pt-BR"]).toContain("Adiciona painel");
    expect(metadata.releaseNotes.en).toContain("Adds an appearance panel");
    expect(metadata.breaking.en).toEqual(["Removes the legacy theme option."]);
    expect(metadata.breaking["pt-BR"]).toEqual([
      "Remove a opção legada de tema.",
    ]);
    expect(metadata.migrations.en).toEqual([
      "Apply migration 0012 before startup.",
    ]);
    expect(metadata.deprecations.en).toEqual([
      "Deprecates the legacy color field.",
    ]);
    expect(metadata.knownLimitations.en).toEqual([
      "Preview uses illustrative data.",
    ]);
    expect(metadata.internalOnly).toBe(false);

    const internal = parsePullRequestMetadata(
      "## Release Notes\n\n- [x] Internal-only change\n",
    );
    expect(internal.internalOnly).toBe(true);

    const structured = buildStructuredChanges({
      commits: [
        {
          sha: "c1",
          subject: "feat(ui): add theme picker",
          body: "",
          author: "A",
        },
        {
          sha: "c2",
          subject: "fix(api): handle expired token",
          body: "",
          author: "B",
        },
        {
          sha: "c3",
          subject: "fix(security): reject forged csrf",
          body: "",
          author: "C",
        },
        {
          sha: "c4",
          subject: "chore(deps): bump vite from 6.0.0 to 6.1.0",
          body: "",
          author: "D",
        },
        {
          sha: "c5",
          subject: "chore(docker): harden compose",
          body: "",
          author: "E",
        },
        {
          sha: "c6",
          subject: "perf(core): cache settings lookups",
          body: "",
          author: "F",
        },
        {
          sha: "c7",
          subject: "docs: update quickstart",
          body: "",
          author: "G",
        },
        {
          sha: "c8",
          subject: "refactor(core): simplify scheduler",
          body: "",
          author: "H",
        },
        {
          sha: "c9",
          subject: "chore(ci): update workflow pins",
          body: "",
          author: "I",
        },
        {
          sha: "c10",
          subject: "feat: ignored internal feature",
          body: "",
          author: "J",
        },
      ],
      pullRequests: [
        {
          number: 50,
          title: "feat: ignored internal feature",
          body: "## Release Notes\n\n- [x] Internal-only change\n",
          labels: ["feature"],
          mergeCommit: "c10",
        },
        {
          number: 51,
          title: "feat: labeled feature",
          body: bilingualPrBody,
          labels: ["feature", "breaking-change", "migration"],
          mergeCommit: "c11",
        },
      ],
      fixtureLimitations: {
        "pt-BR": ["Reserva de interoperabilidade."],
        en: ["Interoperability reservation."],
      },
    });
    // c11 is not in commits list; use a dedicated commit to verify labels/PR notes.
    expect(structured.categories.fixes).toHaveLength(1);
    expect(structured.categories.security).toHaveLength(1);
    expect(structured.categories.dependencies).toHaveLength(1);
    expect(structured.categories.infrastructure).toHaveLength(2);
    expect(structured.categories.performance).toHaveLength(1);
    expect(structured.categories.documentation).toHaveLength(1);
    expect(structured.categories.improvements).toHaveLength(1);
    expect(structured.categories.features).toHaveLength(0);
    expect(structured.categories.fixes[0]?.description.en).toContain(
      "handle expired token",
    );
    expect(structured.knownLimitations).toHaveLength(1);
    expect(structured.knownLimitations[0]?.en).toBe(
      "Interoperability reservation.",
    );

    const withPr = buildStructuredChanges({
      commits: [
        {
          sha: "c11",
          subject: "feat: labeled feature",
          body: "",
          author: "K",
        },
      ],
      pullRequests: [
        {
          number: 51,
          title: "feat: labeled feature",
          body: bilingualPrBody,
          labels: ["feature", "breaking-change", "migration"],
          mergeCommit: "c11",
        },
      ],
    });
    expect(
      withPr.categories.features.map(
        (item: { prNumber?: number }) => item.prNumber,
      ),
    ).toEqual([51]);
    expect(withPr.categories.features[0]?.description["pt-BR"]).toContain(
      "Adiciona painel",
    );
    expect(withPr.breakingChanges[0]?.en).toContain("Removes the legacy");
    expect(withPr.migrations[0]?.en).toContain("Apply migration 0012");
    expect(withPr.deprecations[0]?.en).toContain("Deprecates the legacy");
    expect(withPr.knownLimitations[0]?.en).toContain("Preview uses");
    expect(withPr.translationPending).toEqual([]);
  });

  it("is idempotent, preserves historical changelog entries and published docs", () => {
    const root = createRoot({
      packageVersion: "0.2.0",
      changelogExtra:
        "## [0.2.0] - 2026-12-15\n\n### Added\n- Previous historical feature\n",
    });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [
        {
          sha: "dddddddddddddddddddddddddddddddddddddddd",
          subject: "fix(api): handle timeout",
          body: "",
          author: "Test",
        },
      ],
    });
    const first = generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    expect(first.changedFiles.length).toBeGreaterThan(0);
    const snapshot: Record<string, string> = {};
    for (const relative of [
      ...first.summary.files,
      "docs/published/en/release-notes-v0.2.1.md",
      "docs/published/pt-BR/release-notes-v0.2.1.md",
    ]) {
      snapshot[relative] = fs.readFileSync(path.join(root, relative), "utf8");
    }
    const second = generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    expect(second.changedFiles).toEqual([]);
    for (const [relative, content] of Object.entries(snapshot)) {
      expect(fs.readFileSync(path.join(root, relative), "utf8")).toBe(content);
    }
    const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
    expect(changelog.match(/^## \[0\.2\.1\]/gm)).toHaveLength(1);
    expect(changelog).toContain("## [0.2.0] - 2026-12-15");
    expect(changelog).toContain("- Previous historical feature");
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    expect(
      manifest.releases.filter((entry: any) => entry.version === "0.2.1"),
    ).toHaveLength(1);
    expect(manifest.releases[0].generatedAt).toBe("2026-12-20T00:00:00.000Z");

    // Published versions are immutable.
    manifest.releases[0].status = "published";
    fs.writeFileSync(
      path.join(root, MANIFEST_PATH),
      JSON.stringify(manifest, null, 2) + "\n",
    );
    expect(() =>
      planReleaseDocs({
        root,
        version: "0.2.1",
        releaseType: "stable",
        fixture,
      }),
    ).toThrow(/immutable|Published|published/i);
    expect(() =>
      updateChangelogContent({
        changelogContent: changelog,
        version: "0.2.1",
        section: "## [0.2.1] - 2026-12-21\n\n### Changed\n",
        allowExisting: true,
        immutableVersions: ["0.2.1"],
      }),
    ).toThrow(/immutable/i);
  });

  it("handles a release with no documented changes", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [],
      pullRequests: [],
      knownLimitations: { "pt-BR": [], en: [] },
    });
    const result = generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    expect(result.summary.changeCount).toBe(0);
    const enDoc = fs.readFileSync(
      path.join(root, "docs/published/en/release-notes-v0.2.1.md"),
      "utf8",
    );
    expect(enDoc).toContain("no documented user-facing changes");
    expect(enDoc).not.toContain("## Features");
    expect(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")).toContain(
      "No documented user-facing changes in the release range.",
    );
    const validation = validateReleaseDocs({ root, checkCatalog: false });
    expect(validation.ok).toBe(true);
  });

  it("validates required docs, checksums, translations, tags, secrets and portal catalog", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [
        {
          sha: "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
          subject: "feat(ui): add appearance studio",
          body: "",
          author: "Test",
        },
      ],
      pullRequests: [
        {
          number: 77,
          title: "feat(ui): add appearance studio",
          body: bilingualPrBody,
          labels: ["ui"],
          mergeCommit: "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
        },
      ],
    });
    generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    buildDocsIndex({ root, write: true });
    const initialValidation = validateReleaseDocs({
      root,
      checkCatalog: true,
    });
    expect(initialValidation.errors).toEqual([]);
    expect(initialValidation.ok).toBe(true);

    // Tag/version mismatch
    let result = validateReleaseDocs({
      root,
      version: "0.2.1",
      tag: "v9.9.9",
      checkCatalog: false,
    });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error: string) =>
        /Tag\/version mismatch/.test(error),
      ),
    ).toBe(true);

    // Pending translation blocks stable publication
    const manifestPath = path.join(root, MANIFEST_PATH);
    const originalManifest = fs.readFileSync(manifestPath, "utf8");
    const manifest = JSON.parse(originalManifest);
    manifest.releases[0].translationPending = [
      {
        kind: "release-note",
        id: "x",
        sourceLocale: "en",
        text: "Untranslated",
      },
    ];
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    result = validateReleaseDocs({ root, checkCatalog: false });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error: string) => /translation item/.test(error)),
    ).toBe(true);

    // Prerelease pending translation is a warning unless zero pending required
    manifest.releases[0].releaseType = "prerelease";
    manifest.releases[0].isPrerelease = true;
    manifest.releases[0].version = "0.2.1-rc.1";
    manifest.releases[0].documents = {};
    // restore valid manifest before next corruption check
    fs.writeFileSync(manifestPath, originalManifest);

    // Checksum mismatch
    const ptPath = path.join(
      root,
      "docs/published/pt-BR/release-notes-v0.2.1.md",
    );
    const originalPt = fs.readFileSync(ptPath, "utf8");
    fs.writeFileSync(ptPath, `${originalPt}\nExtra line\n`);
    result = validateReleaseDocs({ root, checkCatalog: false });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error: string) => /checksum mismatch/.test(error)),
    ).toBe(true);

    // Secret / local path in release notes
    fs.writeFileSync(
      ptPath,
      `${originalPt}\nToken: ghp_${"a".repeat(30)}\nPath: /home/someone/project\n`,
    );
    // restore then test missing doc separately
    fs.writeFileSync(ptPath, originalPt);

    // Missing required published release notes
    fs.rmSync(ptPath);
    result = validateReleaseDocs({ root, checkCatalog: false });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error: string) => /missing published/.test(error)),
    ).toBe(true);
    fs.writeFileSync(ptPath, originalPt);

    // Catalog missing release entry
    const catalogPath = path.join(
      root,
      "apps/web/src/docs/generated/docs-catalog.json",
    );
    const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    fs.writeFileSync(
      catalogPath,
      JSON.stringify(
        catalog.filter(
          (entry: any) => !String(entry.slug).startsWith("release-notes-"),
        ),
        null,
        2,
      ) + "\n",
    );
    result = validateReleaseDocs({ root, checkCatalog: true });
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error: string) => /catalog is missing/.test(error)),
    ).toBe(true);
    fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");

    // Invalid version / fixture mismatch failures
    expect(() =>
      generateReleaseDocs({
        root,
        version: "not-semver",
        releaseType: "stable",
        fixture,
      }),
    ).toThrow(/INVALID_VERSION|not a valid SemVer/i);
    expect(() =>
      generateReleaseDocs({
        root,
        version: "0.2.2",
        releaseType: "stable",
        fixture,
      }),
    ).toThrow(/FIXTURE_VERSION_MISMATCH|differs/i);
  });

  it("fails validation when required documentation contains secrets or local paths", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [
        {
          sha: "ffffffffffffffffffffffffffffffffffffffff",
          subject: "fix(docs): sanitize guide",
          body: "",
          author: "Test",
        },
      ],
    });
    generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    const enPath = path.join(root, "docs/published/en/release-notes-v0.2.1.md");
    const content = fs.readFileSync(enPath, "utf8");
    fs.writeFileSync(
      enPath,
      `${content}\nLeaked: ghp_${"b".repeat(30)}\nLocal: /home/local/user/repo\n`,
    );
    const manifestPath = path.join(root, MANIFEST_PATH);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.releases[0].documents.en.checksum = sha256(
      fs.readFileSync(enPath),
    );
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    const validation = validateReleaseDocs({ root, checkCatalog: false });
    expect(validation.ok).toBe(false);
    expect(
      validation.errors.some((error: string) =>
        /sensitive value|local path/.test(error),
      ),
    ).toBe(true);
  });

  it("synchronizes published status without rewriting versioned release notes", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [
        {
          sha: "9999999999999999999999999999999999999999",
          subject: "feat(ui): add theme preview presets",
          body: "",
          author: "Test",
        },
      ],
      pullRequests: [
        {
          number: 101,
          title: "feat(ui): add theme preview presets",
          body: bilingualPrBody,
          labels: ["ui"],
          mergeCommit: "9999999999999999999999999999999999999999",
        },
      ],
    });
    generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    buildDocsIndex({ root, write: true });
    const notesPath = path.join(
      root,
      "docs/releases/v0.2.1/release-notes.en.md",
    );
    const publishedPath = path.join(
      root,
      "docs/published/en/release-notes-v0.2.1.md",
    );
    const notesBefore = fs.readFileSync(notesPath, "utf8");
    const publishedBefore = fs.readFileSync(publishedPath, "utf8");
    const sync = syncReleasePublication({ root, version: "0.2.1" });
    expect(sync.changed).toBe(true);
    expect(fs.readFileSync(notesPath, "utf8")).toBe(notesBefore);
    expect(fs.readFileSync(publishedPath, "utf8")).toBe(publishedBefore);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, MANIFEST_PATH), "utf8"),
    );
    expect(manifest.releases[0].status).toBe("published");
    const catalog = JSON.parse(
      fs.readFileSync(
        path.join(root, "apps/web/src/docs/generated/docs-catalog.json"),
        "utf8",
      ),
    );
    expect(
      catalog.find(
        (entry: any) =>
          entry.locale === "en" && entry.slug === "release-notes-v0.2.1",
      )?.release?.status,
    ).toBe("published");
    expect(validateReleaseDocs({ root, checkCatalog: true }).ok).toBe(true);
    const second = syncReleasePublication({ root, version: "0.2.1" });
    expect(second.changed).toBe(false);
  });

  it("keeps release index and README blocks deterministic", () => {
    const root = createRoot({ packageVersion: "0.2.0" });
    const fixture = fixtureFor({
      version: "0.2.1",
      previousVersion: "0.2.0",
      commits: [
        {
          sha: "abababababababababababababababababababab",
          subject: "fix(ui): align sidebar",
          body: "",
          author: "Test",
        },
      ],
    });
    const result = generateReleaseDocs({
      root,
      version: "0.2.1",
      releaseType: "stable",
      fixture,
    });
    const index = fs.readFileSync(path.join(root, RELEASE_INDEX_PATH), "utf8");
    const table = renderReleaseIndexTable(result.manifest);
    expect(index).toContain(table.trim());
    const replaced = updateReleaseIndexContent(index, result.manifest);
    expect(replaced).toBe(index);
  });
});
