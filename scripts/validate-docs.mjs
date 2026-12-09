import fs from "node:fs";
import path from "node:path";
import { validateReadmeParity } from "./validate-readme-parity.mjs";

const ROOT = process.cwd();
const PUBLISHED_DIR = path.join(ROOT, "docs", "published");
const LANGS = ["pt-BR", "en"];
const EXPECTED_DOCS = [
  "overview.md",
  "live-presentations.md",
  "live-raffle.md",
  "live-interactions.md",
  "mascot-racer.md",
  "crm-guide.md",
  "architecture-overview.md",
  "infrastructure-dr.md",
];

let errors = 0;

for (const lang of LANGS) {
  const dir = path.join(PUBLISHED_DIR, lang);
  if (!fs.existsSync(dir)) {
    console.error(`Missing published docs directory: ${dir}`);
    errors++;
    continue;
  }
  for (const file of EXPECTED_DOCS) {
    const fullPath = path.join(dir, file);
    if (!fs.existsSync(fullPath)) {
      console.error(`Missing published doc: ${fullPath}`);
      errors++;
    }
  }
  // Ensure no AGENTS.md or internal runbooks are in published/
  for (const entry of fs.readdirSync(dir)) {
    if (/agent|claude|internal|secret/i.test(entry)) {
      console.error(`Forbidden internal file in published docs: ${entry}`);
      errors++;
    }
  }
}

const parity = validateReadmeParity();
if (!parity.ok) {
  for (const err of parity.errors) {
    console.error(`[readme-parity] ${err}`);
    errors++;
  }
}

if (errors > 0) {
  console.error(`Documentation validation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(
  `Documentation validation passed: ${EXPECTED_DOCS.length} docs verified across ${LANGS.join(", ")} + README bilingual parity OK.`,
);
