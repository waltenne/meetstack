#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const LOCALES_ROOT = path.resolve(
  process.cwd(),
  "apps",
  "web",
  "src",
  "i18n",
  "locales",
);
const BASE_LANG = "pt-BR";
const TARGET_LANG = "en";

/**
 * Flatten nested JSON object keys into dot-notation paths.
 * @param {unknown} obj
 * @param {string} prefix
 * @returns {string[]}
 */
function flattenKeys(obj, prefix = "") {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return prefix ? [prefix] : [];
  }
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

const baseDir = path.join(LOCALES_ROOT, BASE_LANG);
const targetDir = path.join(LOCALES_ROOT, TARGET_LANG);

if (!fs.existsSync(baseDir) || !fs.existsSync(targetDir)) {
  console.error(
    `Missing locale directories under ${LOCALES_ROOT} (${BASE_LANG}, ${TARGET_LANG}).`,
  );
  process.exit(1);
}

const baseFiles = fs
  .readdirSync(baseDir)
  .filter((f) => f.endsWith(".json"))
  .sort();
const targetFiles = fs
  .readdirSync(targetDir)
  .filter((f) => f.endsWith(".json"))
  .sort();

const allFiles = Array.from(new Set([...baseFiles, ...targetFiles])).sort();
let errors = 0;
let totalKeys = 0;

for (const file of allFiles) {
  const basePath = path.join(baseDir, file);
  const targetPath = path.join(targetDir, file);

  if (!fs.existsSync(basePath)) {
    console.error(`[i18n] Missing ${BASE_LANG}/${file}`);
    errors++;
    continue;
  }
  if (!fs.existsSync(targetPath)) {
    console.error(`[i18n] Missing ${TARGET_LANG}/${file}`);
    errors++;
    continue;
  }

  const baseJson = JSON.parse(fs.readFileSync(basePath, "utf8"));
  const targetJson = JSON.parse(fs.readFileSync(targetPath, "utf8"));

  const baseKeys = new Set(flattenKeys(baseJson));
  const targetKeys = new Set(flattenKeys(targetJson));
  totalKeys += baseKeys.size;

  const missingInTarget = [...baseKeys].filter((k) => !targetKeys.has(k));
  const missingInBase = [...targetKeys].filter((k) => !baseKeys.has(k));

  if (missingInTarget.length > 0) {
    console.error(
      `[i18n] ${file}: missing in ${TARGET_LANG} (${missingInTarget.length}): ${missingInTarget.join(", ")}`,
    );
    errors += missingInTarget.length;
  }
  if (missingInBase.length > 0) {
    console.error(
      `[i18n] ${file}: missing in ${BASE_LANG} (${missingInBase.length}): ${missingInBase.join(", ")}`,
    );
    errors += missingInBase.length;
  }
}

if (errors > 0) {
  console.error(`i18n parity check FAILED with ${errors} discrepancy(ies).`);
  process.exit(1);
}

console.log(
  `i18n parity check PASSED: ${allFiles.length} namespaces, ${totalKeys} keys matched across ${BASE_LANG} and ${TARGET_LANG}.`,
);
