import { execFile, execFileSync, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const clean = process.argv.includes("--clean");
const prebuilt = process.argv.includes("--prebuilt");
const test = process.argv.includes("--test");
const campaignId = `r2-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const evidenceDir =
  process.env.R2_EVIDENCE_DIR || `/tmp/meetstack-${campaignId}`;
const sessionCacheDir =
  process.env.R2_SESSION_CACHE_DIR || "/tmp/meetstack-r1-session-cache";
const webUrl = "http://127.0.0.1:3100";
const apiUrl = "http://127.0.0.1:3102";
function positiveInteger(name, fallback) {
  const value = process.env[name] || fallback;
  if (!/^\d+$/.test(String(value))) {
    throw new Error(`${name} must be a positive integer; received ${value}`);
  }
  return Number(value);
}
const workers = positiveInteger("PW_WORKERS", 1);
const retries = positiveInteger("PW_RETRIES", 0);
if (workers < 1) {
  throw new Error(`PW_WORKERS must be a positive integer; received ${workers}`);
}
if (clean) rmSync(sessionCacheDir, { recursive: true, force: true });
mkdirSync(evidenceDir, { recursive: true });
mkdirSync(sessionCacheDir, { recursive: true, mode: 0o700 });
const campaignStartedAt = new Date().toISOString();
writeFileSync(
  `${evidenceDir}/campaign.json`,
  JSON.stringify(
    {
      campaignId,
      campaignStartedAt,
      pid: process.pid,
      webUrl,
      apiUrl,
      clean,
      test,
      workers,
      retries,
    },
    null,
    2,
  ),
);
function record(event) {
  appendFileSync(
    `${evidenceDir}/events.jsonl`,
    `${JSON.stringify({ timestamp: new Date().toISOString(), ...event })}\n`,
  );
}
const compose = [
  "compose",
  "--project-name",
  "meetstack-r1",
  "--env-file",
  "infra/.env.validation",
  "-f",
  "infra/docker-compose.yml",
  "-f",
  "infra/docker-compose.validation.yml",
  ...(prebuilt ? ["-f", "infra/docker-compose.ci.yml"] : []),
  "--profile",
  "local-db",
  "--profile",
  "local-redis",
  "--profile",
  "local-storage",
];
function run(command, args, env = {}) {
  execFileSync(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: "inherit",
  });
}
function composeRun(...args) {
  run("docker", [...compose, ...args]);
}
async function httpCheck(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return { ok: response.ok, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
async function preflight() {
  const checks = {
    web: await httpCheck(webUrl),
    api: await httpCheck(`${apiUrl}/health/live`),
  };
  const effectiveConfig = {
    webUrl,
    apiUrl,
    externalServers: true,
    workers,
    retries,
  };
  writeFileSync(
    `${evidenceDir}/effective-config.json`,
    JSON.stringify(effectiveConfig, null, 2),
  );
  console.log(
    `[r2] effective configuration: ${JSON.stringify(effectiveConfig)}`,
  );
  console.log(`[r2] preflight: ${JSON.stringify(checks)}`);
  record({ type: "preflight", checks, ...effectiveConfig });
  if (!checks.web.ok || !checks.api.ok) {
    throw new Error(
      `R2 preflight failed; refusing to start Playwright: ${JSON.stringify(checks)}`,
    );
  }
}
function waitHealthy(services) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ready = services.every((service) => {
      try {
        const status = execFileSync(
          "docker",
          [
            "inspect",
            "--format",
            "{{.State.Health.Status}}",
            `meetstack-r1-${service}`,
          ],
          { encoding: "utf8" },
        ).trim();
        return status === "healthy";
      } catch {
        return false;
      }
    });
    if (ready) return;
    execFileSync("sleep", ["1"]);
  }
  throw new Error(`Timed out waiting for: ${services.join(", ")}`);
}

run("docker", [...compose, "config", "-q"]);
if (clean) composeRun("down", "-v", "--remove-orphans");
if (!prebuilt) {
  run("pnpm", [
    "exec",
    "turbo",
    "run",
    "build",
    "--filter=@meetstack/api...",
    "--filter=@meetstack/web...",
  ]);
  composeRun("build", "api", "web");
}
composeRun("up", "-d", "postgres", "redis", "rustfs");
waitHealthy(["postgres", "redis", "rustfs"]);
run("pnpm", ["--filter", "@meetstack/core", "db:migrate"], {
  DATABASE_URL:
    "postgres://r1_meetstack:r1_postgres_secret@127.0.0.1:55432/r1_meetstack",
});
composeRun("up", "-d", "--no-build", "api", "web");
run("node", ["scripts/r1-auth-smoke.mjs"]);
if (test) {
  await preflight();
  record({ type: "playwright-start", command: "pnpm exec playwright test" });
  const child = spawn("pnpm", ["exec", "playwright", "test"], {
    cwd: root,
    env: {
      ...process.env,
      E2E_EXTERNAL_SERVERS: "1",
      E2E_WEB_PORT: "3100",
      E2E_API_PORT: "3102",
      CI: "1",
      PW_REPORTER: "line",
      PW_TEST_TIMEOUT: "30000",
      PW_WORKERS: String(workers),
      PW_RETRIES: String(retries),
      PLAYWRIGHT_JUNIT_OUTPUT_NAME: `${evidenceDir}/r2-results.xml`,
      PW_JUNIT: "1",
      R2_CAMPAIGN_ID: campaignId,
      R2_EVIDENCE_DIR: evidenceDir,
      R2_SESSION_CACHE_DIR: sessionCacheDir,
      E2E_ISOLATED: "1",
    },
    stdio: "inherit",
    detached: true,
  });
  let stopping = false;
  let receivedSignal = null;
  const stopChild = (signal) => {
    if (stopping || child.pid === undefined) return;
    stopping = true;
    record({ type: "playwright-stop-requested", childPid: child.pid, signal });
    try {
      process.kill(-child.pid, signal);
    } catch (error) {
      if (error?.code !== "ESRCH") child.kill(signal);
    }
  };
  const forwardSignal = (signal) => {
    receivedSignal = signal;
    record({ type: "runner-signal", signal, childPid: child.pid });
    stopChild(signal);
  };
  process.once("SIGTERM", forwardSignal);
  process.once("SIGINT", forwardSignal);
  let monitorInFlight = false;
  const monitor = setInterval(async () => {
    if (monitorInFlight || stopping) return;
    monitorInFlight = true;
    const [web, api] = await Promise.all([
      httpCheck(webUrl),
      httpCheck(`${apiUrl}/health/live`),
    ]);
    if (!web.ok || !api.ok) {
      record({ type: "infrastructure-lost", web, api, childPid: child.pid });
      console.error(
        `[r2] infrastructure lost during campaign: ${JSON.stringify({ web, api, childPid: child.pid })}`,
      );
      stopChild("SIGTERM");
    }
    monitorInFlight = false;
  }, 1000);
  try {
    await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => {
        record({ type: "playwright-exit", childPid: child.pid, code, signal });
        writeFileSync(
          `${evidenceDir}/result.json`,
          JSON.stringify(
            {
              campaignId,
              campaignStartedAt,
              campaignFinishedAt: new Date().toISOString(),
              childPid: child.pid,
              code,
              signal,
              runnerSignal: receivedSignal,
            },
            null,
            2,
          ),
        );
        if (code === 0) resolve();
        else
          reject(
            new Error(
              `Playwright campaign ended with code=${code} signal=${signal}`,
            ),
          );
      });
    });
  } finally {
    clearInterval(monitor);
    process.removeListener("SIGTERM", forwardSignal);
    process.removeListener("SIGINT", forwardSignal);
    if (child.exitCode === null && child.signalCode === null)
      stopChild("SIGTERM");
  }
}
