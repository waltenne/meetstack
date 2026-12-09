import fs from "node:fs";
import path from "node:path";
import { DEMO_ROOT, REPO_ROOT } from "../../scripts/server-manager.js";

const cleanAll = process.argv.includes("--all");
const targets = [
  path.join(DEMO_ROOT, "tmp/explainer"),
  path.join(DEMO_ROOT, "public/explainer-pt-BR"),
  path.join(DEMO_ROOT, "public/explainer-en-US"),
];

if (cleanAll) {
  targets.push(path.join(REPO_ROOT, "artifacts/explainer"));
}

for (const target of targets) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    console.log(
      `[explainer-clean] Removed ${path.relative(REPO_ROOT, target)}`,
    );
  }
}
console.log("[explainer-clean] Done (Product Showcase assets untouched).");
