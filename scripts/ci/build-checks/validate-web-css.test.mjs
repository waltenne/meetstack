import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const distAssetsDir = path.resolve("apps/web/dist/assets");

function findIndexCss() {
  const indexHtmlPath = path.resolve("apps/web/dist/index.html");
  assert.ok(
    fs.existsSync(indexHtmlPath),
    `Expected build output ${indexHtmlPath} to exist`,
  );
  assert.ok(
    fs.existsSync(distAssetsDir),
    `Expected build output directory ${distAssetsDir} to exist`,
  );
  const html = fs.readFileSync(indexHtmlPath, "utf8");
  const match = html.match(/href=["']\/?assets\/(index-[^"']+\.css)["']/);
  assert.ok(
    match,
    `Expected index.html to reference a single entry assets/index-*.css stylesheet`,
  );
  const entryName = match[1];
  const fullPath = path.join(distAssetsDir, entryName);
  assert.ok(fs.existsSync(fullPath), `Expected entry CSS ${fullPath} to exist`);
  return {
    name: entryName,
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
  const blockMatches =
    content.match(/\[data-theme-family="?[^"\]]+"?\]/g) ?? [];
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
  const { name, content } = findIndexCss();
  const nonIndexCssFiles = fs
    .readdirSync(distAssetsDir)
    .filter((file) => file.endsWith(".css") && file !== name);
  const chunkCss = nonIndexCssFiles
    .map((file) => fs.readFileSync(path.join(distAssetsDir, file), "utf8"))
    .join("\n");

  const moduleMarkers = [
    { label: "live-presentation.css (--stage-bg)", marker: "--stage-bg" },
    { label: "quiz-motion.css (quizFadeIn)", marker: "quizFadeIn" },
    {
      label: "quiz-motion.css (.quiz-animate-fade)",
      marker: ".quiz-animate-fade",
    },
  ];

  for (const { label, marker } of moduleMarkers) {
    assert.ok(
      !content.includes(marker),
      `${label} leaked into global CSS bundle ${name}`,
    );
    assert.ok(
      chunkCss.includes(marker),
      `${label} missing from split CSS chunks (${nonIndexCssFiles.join(", ") || "none"})`,
    );
  }
});

test("production CSS respects Wave 2 intermediate budget (<= 210,000 bytes raw)", () => {
  const { name, bytes } = findIndexCss();
  const limitBytes = 210_000;
  assert.ok(
    bytes <= limitBytes,
    `${name} is ${bytes} bytes raw, exceeding Wave 2 intermediate budget of ${limitBytes} bytes`,
  );
});
