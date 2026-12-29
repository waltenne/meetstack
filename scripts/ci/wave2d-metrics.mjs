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

const JUSTIFIED_INPUT_TYPES = new Set([
  "file",
  "checkbox",
  "radio",
  "range",
  "color",
  "hidden",
]);

const CANONICAL_PRIMITIVES = [
  "Button",
  "Input",
  "Textarea",
  "Select",
  "FormField",
  "Dialog",
  "AlertDialog",
  "Sheet",
  "Table",
  "Toast",
  "StatusBadge",
  "EmptyState",
  "ErrorState",
  "Skeleton",
  "Progress",
  "Card",
  "Badge",
  "Tabs",
  "Switch",
];

function classifyRawOccurrences(content, tag, isCanonicalDomain) {
  const regex = new RegExp(`<${tag}\\b([^>]*?)>`, "gs");
  let eligible = 0;
  let justified = 0;
  let canonical = 0;
  const lines = content.split(/\r?\n/);

  let match;
  while ((match = regex.exec(content)) !== null) {
    if (isCanonicalDomain) {
      canonical += 1;
      continue;
    }
    const attrs = match[1] || "";
    const before = content.slice(0, match.index);
    const lineIdx = before.split(/\r?\n/).length - 1;
    const prevLine = lineIdx > 0 ? lines[lineIdx - 1] : "";
    const curLine = lines[lineIdx] || "";
    const hasExceptionComment =
      /wave2d-exception:/i.test(prevLine) || /wave2d-exception:/i.test(curLine);

    if (hasExceptionComment) {
      justified += 1;
      continue;
    }

    if (tag === "input") {
      const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*["']([^"']+)["']\s*\})/i);
      const inputType = (typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3] || "text").toLowerCase();
      if (JUSTIFIED_INPUT_TYPES.has(inputType)) {
        justified += 1;
        continue;
      }
    }

    eligible += 1;
  }

  return { canonical, eligible, justified, total: canonical + eligible + justified };
}

function classifyModals(content, isCanonicalDomain) {
  const regex = /fixed inset-0[^"'\n]*(?:dialog|z-50|z-\[)/g;
  const lines = content.split(/\r?\n/);
  let canonical = 0;
  let eligible = 0;
  let justified = 0;

  let match;
  while ((match = regex.exec(content)) !== null) {
    if (isCanonicalDomain) {
      canonical += 1;
      continue;
    }
    const before = content.slice(0, match.index);
    const lineIdx = before.split(/\r?\n/).length - 1;
    const prevLine = lineIdx > 0 ? lines[lineIdx - 1] : "";
    const curLine = lines[lineIdx] || "";
    if (/wave2d-exception:/i.test(prevLine) || /wave2d-exception:/i.test(curLine)) {
      justified += 1;
    } else {
      eligible += 1;
    }
  }

  return { canonical, eligible, justified, total: canonical + eligible + justified };
}

function analyzeDomain(domainRel) {
  const abs = join(ROOT, domainRel);
  const files = walk(abs);
  const isCanonicalDomain = domainRel === "packages/ui/src";
  const stats = {
    domain: domainRel,
    isCanonicalDomain,
    implFiles: 0,
    implLoc: 0,
    cssFiles: 0,
    cssLoc: 0,
    testFiles: 0,
    testLoc: 0,
    files500Plus: [],
    files1000Plus: [],
    uiImports: 0,
    canonicalUsage: {},
    rawButton: 0,
    rawInput: 0,
    rawSelect: 0,
    rawTextarea: 0,
    rawTable: 0,
    fixedInsetModal: 0,
    eligible: { button: 0, input: 0, select: 0, textarea: 0, table: 0, modal: 0 },
    justified: { button: 0, input: 0, select: 0, textarea: 0, table: 0, modal: 0 },
    canonical: { button: 0, input: 0, select: 0, textarea: 0, table: 0, modal: 0 },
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
      if (/@meetstack\/ui/.test(content)) {
        stats.uiImports += 1;
        for (const prim of CANONICAL_PRIMITIVES) {
          const count = (content.match(new RegExp(`<${prim}\\b`, "g")) || []).length;
          if (count > 0) {
            stats.canonicalUsage[prim] = (stats.canonicalUsage[prim] || 0) + count;
          }
        }
      }

      const btn = classifyRawOccurrences(content, "button", isCanonicalDomain);
      const inp = classifyRawOccurrences(content, "input", isCanonicalDomain);
      const sel = classifyRawOccurrences(content, "select", isCanonicalDomain);
      const ta = classifyRawOccurrences(content, "textarea", isCanonicalDomain);
      const tbl = classifyRawOccurrences(content, "table", isCanonicalDomain);
      const mdl = classifyModals(content, isCanonicalDomain);

      stats.rawButton += btn.total;
      stats.rawInput += inp.total;
      stats.rawSelect += sel.total;
      stats.rawTextarea += ta.total;
      stats.rawTable += tbl.total;
      stats.fixedInsetModal += mdl.total;

      stats.eligible.button += btn.eligible;
      stats.eligible.input += inp.eligible;
      stats.eligible.select += sel.eligible;
      stats.eligible.textarea += ta.eligible;
      stats.eligible.table += tbl.eligible;
      stats.eligible.modal += mdl.eligible;

      stats.justified.button += btn.justified;
      stats.justified.input += inp.justified;
      stats.justified.select += sel.justified;
      stats.justified.textarea += ta.justified;
      stats.justified.table += tbl.justified;
      stats.justified.modal += mdl.justified;

      stats.canonical.button += btn.canonical;
      stats.canonical.input += inp.canonical;
      stats.canonical.select += sel.canonical;
      stats.canonical.textarea += ta.canonical;
      stats.canonical.table += tbl.canonical;
      stats.canonical.modal += mdl.canonical;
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
  uiConsumerFiles: results.reduce((s, r) => s + r.uiImports, 0),
  eligible: {
    button: results.reduce((s, r) => s + r.eligible.button, 0),
    input: results.reduce((s, r) => s + r.eligible.input, 0),
    select: results.reduce((s, r) => s + r.eligible.select, 0),
    textarea: results.reduce((s, r) => s + r.eligible.textarea, 0),
    table: results.reduce((s, r) => s + r.eligible.table, 0),
    modal: results.reduce((s, r) => s + r.eligible.modal, 0),
  },
  justified: {
    button: results.reduce((s, r) => s + r.justified.button, 0),
    input: results.reduce((s, r) => s + r.justified.input, 0),
    select: results.reduce((s, r) => s + r.justified.select, 0),
    textarea: results.reduce((s, r) => s + r.justified.textarea, 0),
    table: results.reduce((s, r) => s + r.justified.table, 0),
    modal: results.reduce((s, r) => s + r.justified.modal, 0),
  },
  canonical: {
    button: results.reduce((s, r) => s + r.canonical.button, 0),
    input: results.reduce((s, r) => s + r.canonical.input, 0),
    select: results.reduce((s, r) => s + r.canonical.select, 0),
    textarea: results.reduce((s, r) => s + r.canonical.textarea, 0),
    table: results.reduce((s, r) => s + r.canonical.table, 0),
    modal: results.reduce((s, r) => s + r.canonical.modal, 0),
  },
  canonicalUsage: results.reduce((acc, r) => {
    for (const [k, v] of Object.entries(r.canonicalUsage)) {
      acc[k] = (acc[k] || 0) + v;
    }
    return acc;
  }, {}),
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
    `Raw HTML (total): <button>=${totals.rawButton} <input>=${totals.rawInput} <select>=${totals.rawSelect} <textarea>=${totals.rawTextarea} <table>=${totals.rawTable} fixed-inset-modal=${totals.fixedInsetModal}`,
  );
  console.log(
    `Canonical (packages/ui): <button>=${totals.canonical.button} <input>=${totals.canonical.input} <select>=${totals.canonical.select} <textarea>=${totals.canonical.textarea} <table>=${totals.canonical.table} modal=${totals.canonical.modal}`,
  );
  console.log(
    `Eligible (non-canonical): <button>=${totals.eligible.button} <input>=${totals.eligible.input} <select>=${totals.eligible.select} <textarea>=${totals.eligible.textarea} <table>=${totals.eligible.table} modal=${totals.eligible.modal}`,
  );
  console.log(
    `Justified exceptions: <button>=${totals.justified.button} <input>=${totals.justified.input} <select>=${totals.justified.select} <textarea>=${totals.justified.textarea} <table>=${totals.justified.table} modal=${totals.justified.modal}`,
  );
  console.log(`UI consumers: ${totals.uiConsumerFiles} files`);
  if (output.distAssets) {
    console.log(
      `Dist CSS: entry=${output.distAssets.entryCss?.bytes ?? "N/A"} bytes (${output.distAssets.cssChunkCount} chunks, ${output.distAssets.totalCssBytes} total) | JS: ${output.distAssets.jsChunkCount} chunks, ${output.distAssets.totalJsBytes} bytes`,
    );
  }
}
