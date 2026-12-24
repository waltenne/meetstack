import { execFileSync } from "node:child_process";
import { readFileSync, globSync } from "node:fs";
import { relative } from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const conditional = new Set([
  "packages/core/test/tls-integration.test.ts",
  "modules/live-presentations/test/document-converter.test.ts",
]);

export function verifyTests(suites) {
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
  let passed = 0,
    skipped = 0;
  for (const suite of suites) {
    const file = relative(process.cwd(), suite.name);
    assert.ok(suite.assertionResults.length, "No tests in " + file);
    for (const { status } of suite.assertionResults) {
      if (status === "skipped" && conditional.has(file)) {
        skipped++;
        continue;
      }
      assert.equal(status, "passed", "Required test did not pass in " + file);
      passed++;
    }
    assert.equal(suite.status, "passed", "Suite failure in " + file);
    assert.ok(
      required.delete(file),
      "Unexpected or duplicate report for " + file,
    );
  }
  assert.deepEqual([...required], [], "Missing required suites");
  return { passed, skipped };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const results = globSync(
    "{apps,modules,packages}/*/.turbo/results.json",
  ).flatMap((file) => JSON.parse(readFileSync(file, "utf8")).testResults);
  console.log(JSON.stringify(verifyTests(results)));
}
