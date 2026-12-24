import { execFileSync } from "node:child_process";
import { readFileSync, globSync } from "node:fs";
import { relative } from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const conditional = new Set([
  "packages/core/test/tls-integration.test.ts",
  "modules/live-presentations/test/document-converter.test.ts",
]);

export function verifyTests(suites, options = {}) {
  const requireConditional = Boolean(options.requireConditional);
  const required = new Set(
    execFileSync(
      "git",
      [
        "ls-files",
        "-z",
        "--",
        "apps/*.test.ts",
        "modules/*.test.ts",
        "packages/*.test.ts",
        "apps/*.test.tsx",
        "modules/*.test.tsx",
        "packages/*.test.tsx",
      ],
      { encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean),
  );
  assert.ok(required.size, "Missing test inventory");

  let passed = 0;
  let failed = 0;
  let conditionalSkipped = 0;
  let unexpectedSkipped = 0;
  const seen = new Set();

  for (const suite of suites) {
    const file = relative(process.cwd(), suite.name);
    assert.ok(suite.assertionResults.length, "No tests in " + file);
    for (const { status } of suite.assertionResults) {
      if (status === "passed") {
        passed++;
      } else if (
        status === "skipped" ||
        status === "pending" ||
        status === "todo"
      ) {
        if (conditional.has(file) && !requireConditional) {
          conditionalSkipped++;
        } else {
          unexpectedSkipped++;
        }
      } else {
        failed++;
      }
    }
    assert.equal(failed, 0, `Failed tests detected (${failed}) in ${file}`);
    assert.equal(
      unexpectedSkipped,
      0,
      `Required test unexpectedly skipped/pending (${unexpectedSkipped}) in ${file}`,
    );
    assert.equal(suite.status, "passed", "Suite failure in " + file);
    assert.ok(
      required.delete(file),
      "Unexpected or duplicate report for " + file,
    );
    seen.add(file);
  }

  const unexecuted = [...required];
  assert.deepEqual(unexecuted, [], "Missing required suites");

  return {
    passed,
    failed,
    conditional: conditionalSkipped,
    skipped: unexpectedSkipped,
    unexecuted: unexecuted.length,
    suitesExecuted: seen.size,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const results = globSync(
    "{apps,modules,packages}/*/.turbo/results.json",
  ).flatMap((file) => JSON.parse(readFileSync(file, "utf8")).testResults);
  const requireConditional = process.env.REQUIRE_CONDITIONAL_TESTS === "1";
  console.log(JSON.stringify(verifyTests(results, { requireConditional })));
}
