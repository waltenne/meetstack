#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const ROOT = process.cwd();

const DOMAINS = [
  "apps/web/src",
  "packages/ui/src",
  "modules/crm/src",
  "modules/live-interactions/src",
  "modules/live-presentations/src",
  "modules/live-raffle/src",
  "modules/mascot-racer/src",
];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function isTestFile(rel) {
  return (
    /(?:^|\/)(?:test|tests|__tests__)\//.test(rel) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(rel)
  );
}

function countLines(file) {
  const txt = readFileSync(file, "utf8");
  if (!txt) return 0;
  return txt.split(/\r?\n/).length;
}

function analyzeDomain(domainRel) {
  const abs = join(ROOT, domainRel);
  const files = walk(abs);
  const stats = {
    domain: domainRel,
    implFiles: 0,
    implLoc: 0,
    cssFiles: 0,
    cssLoc: 0,
    testFiles: 0,
    testLoc: 0,
    files500Plus: [],
    files1000Plus: [],
    uiImports: 0,
    rawButton: 0,
    rawInput: 0,
    rawSelect: 0,
    rawTextarea: 0,
    rawTable: 0,
    fixedInsetModal: 0,
  };

  for (const f of files) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    const ext = extname(f);
    if (ext === ".css") {
      stats.cssFiles += 1;
      stats.cssLoc += countLines(f);
      continue;
    }
    if (![".ts", ".tsx"].includes(ext)) continue;

    const loc = countLines(f);
    if (isTestFile(rel)) {
      stats.testFiles += 1;
      stats.testLoc += loc;
      continue;
    }

    stats.implFiles += 1;
    stats.implLoc += loc;
    if (loc >= 500) stats.files500Plus.push({ file: rel, loc });
    if (loc >= 1000) stats.files1000Plus.push({ file: rel, loc });

    if (ext === ".tsx") {
      const content = readFileSync(f, "utf8");
      if (/@meetstack\/ui/.test(content)) stats.uiImports += 1;
      stats.rawButton += (content.match(/<button\b/g) || []).length;
      stats.rawInput += (content.match(/<input\b/g) || []).length;
      stats.rawSelect += (content.match(/<select\b/g) || []).length;
      stats.rawTextarea += (content.match(/<textarea\b/g) || []).length;
      stats.rawTable += (content.match(/<table\b/g) || []).length;
      stats.fixedInsetModal += (
        content.match(/fixed inset-0[^"'\n]*(?:dialog|z-50|z-\[)/g) || []
      ).length;
    }
  }

  return stats;
}

function measureDistAssets() {
  const assetsDir = join(ROOT, "apps/web/dist/assets");
  if (!existsSync(assetsDir)) return null;
  const files = readdirSync(assetsDir);
  let entryCss = null;
  const cssChunks = [];
  const jsChunks = [];
  for (const name of files) {
    const size = statSync(join(assetsDir, name)).size;
    if (name.endsWith(".css")) {
      cssChunks.push({ name, bytes: size });
      if (/^index-.*\.css$/.test(name)) entryCss = { name, bytes: size };
    } else if (name.endsWith(".js")) {
      jsChunks.push({ name, bytes: size });
    }
  }
  const totalCssBytes = cssChunks.reduce((s, c) => s + c.bytes, 0);
  const totalJsBytes = jsChunks.reduce((s, c) => s + c.bytes, 0);
  return {
    entryCss,
    cssChunkCount: cssChunks.length,
    totalCssBytes,
    jsChunkCount: jsChunks.length,
    totalJsBytes,
  };
}

const results = DOMAINS.map(analyzeDomain);
const totals = {
  implFiles: results.reduce((s, r) => s + r.implFiles, 0),
  implLoc: results.reduce((s, r) => s + r.implLoc, 0),
  cssFiles: results.reduce((s, r) => s + r.cssFiles, 0),
  cssLoc: results.reduce((s, r) => s + r.cssLoc, 0),
  testFiles: results.reduce((s, r) => s + r.testFiles, 0),
  testLoc: results.reduce((s, r) => s + r.testLoc, 0),
  files500Plus: results.reduce((s, r) => s + r.files500Plus.length, 0),
  files1000Plus: results.reduce((s, r) => s + r.files1000Plus.length, 0),
  files1000PlusTsx: results.reduce(
    (s, r) => s + r.files1000Plus.filter((x) => x.file.endsWith(".tsx")).length,
    0,
  ),
  files1000PlusTs: results.reduce(
    (s, r) => s + r.files1000Plus.filter((x) => x.file.endsWith(".ts")).length,
    0,
  ),
  rawButton: results.reduce((s, r) => s + r.rawButton, 0),
  rawInput: results.reduce((s, r) => s + r.rawInput, 0),
  rawSelect: results.reduce((s, r) => s + r.rawSelect, 0),
  rawTextarea: results.reduce((s, r) => s + r.rawTextarea, 0),
  rawTable: results.reduce((s, r) => s + r.rawTable, 0),
  fixedInsetModal: results.reduce((s, r) => s + r.fixedInsetModal, 0),
};

const docsDir = join(
  ROOT,
  "docs/roadmap/frontend-engineering-2.0/wave-02d-component-standardization-modularization",
);
let docsLoc = 0;
let docsFiles = 0;
if (existsSync(docsDir)) {
  for (const name of readdirSync(docsDir)) {
    if (name.endsWith(".md")) {
      docsFiles += 1;
      docsLoc += countLines(join(docsDir, name));
    }
  }
}

const output = {
  generatedAt: new Date().toISOString(),
  totals: { ...totals, docsFiles, docsLoc },
  domains: results.map(({ files500Plus, files1000Plus, ...rest }) => ({
    ...rest,
    files500PlusCount: files500Plus.length,
    files1000PlusCount: files1000Plus.length,
  })),
  files1000Plus: results
    .flatMap((r) => r.files1000Plus)
    .sort((a, b) => b.loc - a.loc),
  distAssets: measureDistAssets(),
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(output, null, 2));
} else {
  console.log("=== Wave 2D Frontend Metrics ===");
  console.log(
    `Impl: ${totals.implFiles} files, ${totals.implLoc} LOC | CSS: ${totals.cssFiles} files, ${totals.cssLoc} LOC | Tests: ${totals.testFiles} files, ${totals.testLoc} LOC | Wave 2D Docs: ${docsFiles} files, ${docsLoc} LOC`,
  );
  console.log(
    `>= 500 LOC: ${totals.files500Plus} | >= 1,000 LOC: ${totals.files1000Plus} (${totals.files1000PlusTsx} .tsx + ${totals.files1000PlusTs} .ts)`,
  );
  console.log(
    `Raw HTML: <button>=${totals.rawButton} <input>=${totals.rawInput} <select>=${totals.rawSelect} <textarea>=${totals.rawTextarea} <table>=${totals.rawTable} fixed-inset-modal=${totals.fixedInsetModal}`,
  );
  if (output.distAssets) {
    console.log(
      `Dist CSS: entry=${output.distAssets.entryCss?.bytes ?? "N/A"} bytes (${output.distAssets.cssChunkCount} chunks, ${output.distAssets.totalCssBytes} total) | JS: ${output.distAssets.jsChunkCount} chunks, ${output.distAssets.totalJsBytes} bytes`,
    );
  }
}
