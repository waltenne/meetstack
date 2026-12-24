import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const internalDoc =
  /^(?:README(?:\.pt-BR)?\.md|CONTRIBUTING\.md|LICENSE|docs\/(?:architecture|decisions|engineering|roadmap|archive)\/.+\.md)$/;
const localSource =
  /^(apps\/(?:web|api)|modules\/[^/]+)\/(?:src|test)\/.+\.tsx?$/;

export function classify(files, full = false) {
  const fallback = { profile: "PR_FULL", docs_only: false, affected: [] };
  if (full || !files.length) return fallback;
  if (files.every((file) => internalDoc.test(file)))
    return { profile: "PR_STANDARD", docs_only: true, affected: [] };
  const roots = new Set();
  for (const file of files) {
    if (internalDoc.test(file)) continue;
    const match = localSource.exec(file);
    if (!match) return fallback;
    roots.add(match[1]);
  }
  const workspaces = new Map();
  for (const dir of ["apps", "modules", "packages"]) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = dir + "/" + entry.name;
      const pkg = JSON.parse(readFileSync(path + "/package.json", "utf8"));
      workspaces.set(path, pkg);
    }
  }
  const affected = new Set();
  for (const root of roots) {
    if (!workspaces.has(root)) return fallback;
    affected.add(workspaces.get(root).name);
  }
  for (const name of affected) {
    for (const pkg of workspaces.values()) {
      if (
        [
          "dependencies",
          "devDependencies",
          "peerDependencies",
          "optionalDependencies",
        ].some((key) => Object.hasOwn(pkg[key] ?? {}, name))
      )
        affected.add(pkg.name);
    }
  }
  return {
    profile: "PR_STANDARD",
    docs_only: false,
    affected: [...affected].sort(),
  };
}

export function discover(env) {
  const head = git("rev-parse", "HEAD").trim();
  if (env.REQUESTED_REF && env.REQUESTED_REF !== head)
    throw Error("Unexpected checkout SHA");
  if (
    env.REQUESTED_REF ||
    env.FORCE_FULL === "true" ||
    env.GITHUB_EVENT_NAME === "schedule" ||
    !/^[a-f0-9]{40}$/.test(env.BASE_SHA)
  )
    return classify([], true);
  try {
    const files = git(
      "diff",
      "--no-renames",
      "--name-only",
      "-z",
      env.BASE_SHA,
      head,
      "--",
    )
      .split("\0")
      .filter(Boolean);
    return classify(files);
  } catch {
    return classify([], true);
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const scope = discover(process.env);
  if (process.env.REQUESTED_REF) scope.profile = "RELEASE";
  else if (
    process.env.GITHUB_EVENT_NAME === "schedule" ||
    process.env.NIGHTLY === "true"
  )
    scope.profile = "NIGHTLY";
  console.log(JSON.stringify(scope));
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `docs_only=${scope.docs_only}\nprofile=${scope.profile}\naffected=${JSON.stringify(scope.affected)}\n`,
    );
}
