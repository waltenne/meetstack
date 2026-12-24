import { verifyTests } from "./verify-tests.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, discover } from "./scope.mjs";

test("only internal prose is eligible for docs-only", () => {
  assert.equal(classify(["docs/roadmap/a.md", "README.md"]).docs_only, true);
  for (const file of [
    "packages/core/src/a.ts",
    "packages/contracts/index.ts",
    "packages/realtime/test/x.ts",
    "apps/web/Dockerfile",
    "infra/docker-compose.yml",
    "scripts/validate-docs.mjs",
    "docs/published/a.md",
    "docs/releases/releases-manifest.json",
    "pnpm-lock.yaml",
    ".github/workflows/ci.yml",
    "unknown",
  ]) {
    assert.equal(classify(["README.md", file]).profile, "PR_FULL", file);
  }
});
test("module changes include downstream apps", () => {
  const scope = classify(["modules/live-interactions/src/index.ts"]);
  assert.equal(scope.docs_only, false);
  assert.ok(scope.affected.includes("@meetstack/api"));
  assert.ok(scope.affected.includes("@meetstack/module-live-interactions"));
});
test("missing diff, forced run and release cannot downgrade", () => {
  assert.equal(classify([]).profile, "PR_FULL");
  assert.equal(classify(["README.md"], true).docs_only, false);
  assert.equal(discover({ BASE_SHA: "invalid" }).profile, "PR_FULL");
  assert.throws(() => discover({ REQUESTED_REF: "bad" }), /SHA/);
});

test("integration gate fails on missing reports and unexpected skips", () => {
  assert.throws(() => verifyTests([]), /Missing required/);
  assert.throws(
    () =>
      verifyTests([
        {
          name: "apps/api/test/storage-integration.test.ts",
          assertionResults: [{ status: "skipped" }],
        },
      ]),
    /Required test/,
  );
});

test("failed suite teardown blocks even when assertions pass", () => {
  assert.throws(
    () =>
      verifyTests([
        {
          name: "apps/api/test/storage-integration.test.ts",
          status: "failed",
          assertionResults: [{ status: "passed" }],
        },
      ]),
    /Suite failure/,
  );
});
