import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const distAssetsDir = path.resolve("apps/web/dist/assets");

function findIndexCss() {
  assert.ok(
    fs.existsSync(distAssetsDir),
    `Expected build output directory ${distAssetsDir} to exist`,
  );
  const files = fs
    .readdirSync(distAssetsDir)
    .filter((file) => /^index-.*\.css$/.test(file));
  assert.equal(
    files.length,
    1,
    `Expected exactly 1 index-*.css bundle, found ${files.length}: ${files.join(", ")}`,
  );
  const fullPath = path.join(distAssetsDir, files[0]);
  return {
    name: files[0],
    content: fs.readFileSync(fullPath, "utf8"),
    bytes: fs.statSync(fullPath).size,
  };
}

test("production CSS includes all 6 theme families and 12 light/dark blocks", () => {
  const { content } = findIndexCss();
  const families = [
    "original",
    "graphite",
    "slate",
    "midnight",
    "stone",
    "studio",
  ];
  for (const family of families) {
    assert.match(
      content,
      new RegExp(`\\[data-theme-family="?${family}"?\\]`),
      `Missing theme family selector for "${family}"`,
    );
  }
  const blockMatches = content.match(/\[data-theme-family="?[^"\]]+"?\]/g) ?? [];
  assert.ok(
    blockMatches.length >= 12,
    `Expected at least 12 [data-theme-family] blocks (6 families x light/dark), found ${blockMatches.length}`,
  );
});

test("production CSS contains zero hsl(undefined) tokens", () => {
  const { content } = findIndexCss();
  assert.ok(
    !content.includes("hsl(undefined)"),
    "Production CSS must not contain hsl(undefined)",
  );
});

test("production CSS preserves accessibility, density, and motion rules", () => {
  const { content } = findIndexCss();
  for (const marker of [
    /data-contrast="?high"?/,
    /data-motion="?reduced"?/,
    /data-text-scale=/,
    /data-density=/,
  ]) {
    assert.match(
      content,
      marker,
      `Production CSS missing accessibility marker: ${marker}`,
    );
  }
});

test("production CSS isolates module-specific styles from the global bundle", () => {
  const { content } = findIndexCss();
  assert.ok(
    !content.includes(".slide-canvas"),
    "live-presentation.css leaked into global CSS bundle",
  );
  assert.ok(
    !content.includes("quiz-pop"),
    "quiz-motion.css leaked into global CSS bundle",
  );
});

test("production CSS respects Wave 2 intermediate budget (<= 210,000 bytes raw)", () => {
  const { name, bytes } = findIndexCss();
  const limitBytes = 210_000;
  assert.ok(
    bytes <= limitBytes,
    `${name} is ${bytes} bytes raw, exceeding Wave 2 intermediate budget of ${limitBytes} bytes`,
  );
});
