import fs from "node:fs";
import path from "node:path";
import { DEMO_ROOT, DEMO_STATE_DIR, REPO_ROOT } from "./server-manager.js";

const TMP_DIR = path.join(DEMO_ROOT, "tmp");
const PUBLIC_DIR = path.join(DEMO_ROOT, "public");
const DOCS_DEMO_DIR = path.join(REPO_ROOT, "docs/assets/demo");
const ARTIFACTS_DEMO_DIR = path.join(REPO_ROOT, "artifacts/demo");

function removeIfExists(targetPath: string, label: string): void {
  if (!fs.existsSync(targetPath)) {
    console.log(`[clean] Already clean: ${label}`);
    return;
  }
  fs.rmSync(targetPath, { recursive: true, force: true });
  console.log(`[clean] Removed: ${label}`);
}

function main(): void {
  const includeAll = process.argv.slice(2).includes("--all");

  removeIfExists(TMP_DIR, "demo-pipeline/tmp");
  removeIfExists(PUBLIC_DIR, "demo-pipeline/public");
  removeIfExists(DEMO_STATE_DIR, DEMO_STATE_DIR);

  if (includeAll) {
    removeIfExists(DOCS_DEMO_DIR, "docs/assets/demo");
    removeIfExists(ARTIFACTS_DEMO_DIR, "artifacts/demo");
  } else {
    console.log(
      "[clean] Preserved versioned docs/assets/demo/ (pass --all to remove outputs).",
    );
  }
}

main();
