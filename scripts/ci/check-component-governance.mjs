#!/usr/bin/env node
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const ROOT = process.cwd();
const errors = [];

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

// 1. packages/ui must not import from apps/web or modules/*
const uiDir = join(ROOT, "packages/ui/src");
for (const file of walk(uiDir)) {
  if (![".ts", ".tsx"].includes(extname(file))) continue;
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  const content = readFileSync(file, "utf8");
  const forbidden = content.match(
    /from\s+["'](?:\.\.\/)*(?:apps\/web|modules\/|@meetstack\/(?:web|crm|live-))/g,
  );
  if (forbidden) {
    errors.push(
      `[ui-boundary] ${rel} contains forbidden upward import(s): ${forbidden.join(", ")}`,
    );
  }
}

// 2. Modules must not import another module's internals
const modulesDir = join(ROOT, "modules");
if (existsSync(modulesDir)) {
  for (const mod of readdirSync(modulesDir, { withFileTypes: true })) {
    if (!mod.isDirectory()) continue;
    const modName = mod.name;
    for (const file of walk(join(modulesDir, modName, "src"))) {
      if (![".ts", ".tsx"].includes(extname(file))) continue;
      const rel = relative(ROOT, file).replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      const regex = /from\s+["'][^"']*modules\/([^/"']+)/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        if (match[1] !== modName) {
          errors.push(
            `[cross-module] ${rel} imports internal module '${match[1]}'`,
          );
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error("Component governance violations found:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  "Component governance check PASS (0 packages/ui boundary violations, 0 cross-module imports).",
);
