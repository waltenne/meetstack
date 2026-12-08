#!/usr/bin/env node
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BRIDGE_DIR = resolve(
  __dirname,
  "../modules/live-presentations/src/bridge/meetstack-slidev-bridge",
);

function parseArgs(argv) {
  const args = {
    project: "",
    entry: "slides.md",
    output: resolve("presentation.meetstack.zip"),
    base: "./",
  };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === "--project" && val) {
      args.project = resolve(val);
      i += 1;
    } else if (key === "--entry" && val) {
      args.entry = val;
      i += 1;
    } else if (key === "--output" && val) {
      args.output = resolve(val);
      i += 1;
    } else if (key === "--base" && val) {
      args.base = val;
      i += 1;
    }
  }
  if (!args.project) {
    console.error(
      "Usage: meetstack-slidev-pack --project <dir> [--entry slides.md] [--output out.meetstack.zip] [--base ./]",
    );
    process.exit(1);
  }
  return args;
}

function collectFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push({ full, rel: relative(baseDir, full).replace(/\\/g, "/") });
    }
  }
  return results;
}

function injectAddonIntoFrontmatter(slidesContent, addonRelPath) {
  if (!slidesContent.startsWith("---")) {
    return `---\nrouterMode: hash\naddons:\n  - ${addonRelPath}\n---\n\n${slidesContent}`;
  }
  const endIdx = slidesContent.indexOf("\n---", 3);
  if (endIdx === -1) return slidesContent;
  let frontmatter = slidesContent.slice(0, endIdx);
  const rest = slidesContent.slice(endIdx);
  if (!/^routerMode\s*:/m.test(frontmatter)) {
    frontmatter = `${frontmatter}\nrouterMode: hash`;
  }
  if (/^addons\s*:/m.test(frontmatter)) {
    return (
      frontmatter.replace(/^addons\s*:\s*$/m, `addons:\n  - ${addonRelPath}`) +
      rest
    );
  }
  return `${frontmatter}\naddons:\n  - ${addonRelPath}${rest}`;
}

async function main() {
  const opts = parseArgs(process.argv);
  if (!existsSync(opts.project)) {
    console.error(`Project directory not found: ${opts.project}`);
    process.exit(1);
  }

  const workDir = mkdtempSync(join(tmpdir(), "meetstack-slidev-pack-"));
  try {
    cpSync(opts.project, workDir, {
      recursive: true,
      filter: (src) => {
        const name = src.split("/").pop();
        return name !== "node_modules" && name !== ".git" && name !== "dist";
      },
    });

    const origNodeModules = join(opts.project, "node_modules");
    if (existsSync(origNodeModules)) {
      symlinkSync(origNodeModules, join(workDir, "node_modules"), "dir");
    }

    const addonDest = join(workDir, "addons/meetstack-slidev-bridge");
    mkdirSync(addonDest, { recursive: true });
    cpSync(BRIDGE_DIR, addonDest, { recursive: true });

    const entryPath = join(workDir, opts.entry);
    if (!existsSync(entryPath)) {
      console.error(`Entry file not found: ${entryPath}`);
      process.exit(1);
    }

    const rawSlides = readFileSync(entryPath, "utf8")
      .replace(/(["'(])\/assets\//g, "$1./assets/");
    writeFileSync(
      entryPath,
      injectAddonIntoFrontmatter(rawSlides, addonDest),
      "utf8",
    );

    execFileSync(
      "pnpm",
      [
        "exec",
        "slidev",
        "build",
        opts.entry,
        "--base",
        opts.base,
        "--out",
        "dist",
        "--without-notes",
      ],
      { cwd: workDir, stdio: "inherit" },
    );

    const distDir = join(workDir, "dist");
    const distFiles = collectFiles(distDir);
    const checksums = {};
    for (const f of distFiles) {
      const hash = createHash("sha256")
        .update(readFileSync(f.full))
        .digest("hex");
      checksums[`dist/${f.rel}`] = hash;
    }

    let pkg = {};
    const pkgPath = join(opts.project, "package.json");
    if (existsSync(pkgPath)) {
      pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    }

    const cliDir = realpathSync(join(opts.project, "node_modules/@slidev/cli"));
    const slidevVersion = JSON.parse(readFileSync(join(cliDir, "package.json"), "utf8")).version;
    const cliRequire = createRequire(join(cliDir, "package.json"));
    const { parse } = await import(pathToFileURL(cliRequire.resolve("@slidev/parser")).href);
    const parsed = await parse(rawSlides, entryPath);
    const bridgeVersion = JSON.parse(readFileSync(join(BRIDGE_DIR, "package.json"), "utf8")).version;

    const externalMatches =
      rawSlides.match(/https?:\/\/[^\s)"'<>]+/g) || [];
    const externalResources = Array.from(new Set(externalMatches));

    const manifest = {
      format: "meetstack-slidev",
      formatVersion: 1,
      title: pkg.description || pkg.name || "Slidev Presentation",
      slidevVersion: String(slidevVersion).replace(/^[\^~]/, ""),
      bridgeVersion,
      slideCount: parsed.slides.length,
      entrypoint: "dist/index.html",
      aspectRatio: "16:9",
      capabilities: {
        navigation: true,
        clickSteps: true,
        transitions: true,
        darkMode: true,
        offline: externalResources.length === 0,
      },
      offlineStatus:
        externalResources.length === 0
          ? "fully_local"
          : "local_with_optional_external",
      externalResources,
      warnings: [],
      checksums,
      generatedAt: new Date().toISOString(),
    };

    writeFileSync(
      join(workDir, "manifest.json"),
      JSON.stringify(manifest, null, 2),
      "utf8",
    );

    mkdirSync(dirname(opts.output), { recursive: true });
    if (existsSync(opts.output)) rmSync(opts.output);

    execFileSync("zip", ["-r", opts.output, "manifest.json", "dist"], {
      cwd: workDir,
      stdio: "inherit",
    });

    const size = statSync(opts.output).size;
    console.log(
      `[meetstack-slidev-pack] Bundle created: ${opts.output} (${size} bytes)`,
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
