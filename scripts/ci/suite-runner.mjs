#!/usr/bin/env node
/**
 * Deterministic test suite runner for MeetStack Phase 2B.
 *
 * Separates execution into independent, verifiable suites:
 *   unit | contract | component | integration | security |
 *   governance | performance | e2e-smoke | e2e-full
 *
 * Usage:
 *   node scripts/ci/suite-runner.mjs <suite> [--json]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(new URL("../..", import.meta.url).pathname);

export const SUITES = {
  contract: {
    description: "Contract tests (@meetstack/contracts)",
    runner: "vitest",
    workspace: "packages/contracts",
    files: [
      "packages/contracts/test/contracts.test.ts",
      "packages/contracts/test/iam.test.ts",
      "packages/contracts/test/manifest.test.ts",
      "packages/contracts/test/mascot-racer.test.ts",
      "packages/contracts/test/partial-updates.test.ts",
      "packages/contracts/test/presentation.test.ts",
      "packages/contracts/test/raffle.test.ts",
      "packages/contracts/test/session.test.ts",
      "packages/contracts/test/storage.test.ts",
    ],
  },
  component: {
    description: "UI & Web component tests (@meetstack/ui, @meetstack/web)",
    runner: "vitest-multi",
    workspaces: [
      {
        dir: "packages/ui",
        files: [
          "packages/ui/test/configuration-dialog.test.ts",
          "packages/ui/test/confirm-dialog.test.ts",
          "packages/ui/test/design-system-primitives.test.ts",
          "packages/ui/test/engagement-dialogs.test.ts",
          "packages/ui/test/engagement-modals-a11y.test.ts",
          "packages/ui/test/engagement-shells.test.ts",
          "packages/ui/test/visual-regression-prevention.test.ts",
          "packages/ui/test/wave2d-hardening.test.ts",
        ],
      },
      {
        dir: "apps/web",
        files: [
          "apps/web/src/components/admin/__tests__/AdminSearchDialog.test.tsx",
          "apps/web/src/components/docs/__tests__/docs.test.ts",
          "apps/web/src/i18n/lazy-loading.test.ts",
          "apps/web/src/lib/__tests__/wave3-lifecycle.test.ts",
          "apps/web/src/wave1-security-shell.test.ts",
          "apps/web/test/accent-tokens.test.ts",
          "apps/web/test/appearance-engine.test.ts",
          "apps/web/test/catalog.test.ts",
          "apps/web/test/i18n-languages.test.ts",
          "apps/web/test/module-domains.test.ts",
          "apps/web/test/must-change-password-gate.test.tsx",
          "apps/web/test/settings-pagination.test.ts",
        ],
      },
      {
        dir: "modules/live-raffle",
        files: [
          "modules/live-raffle/src/presentation/__tests__/RaffleShell.table-a11y.test.tsx",
        ],
      },
    ],
  },
  security: {
    description:
      "Security, IAM, RBAC, CSRF, rate-limit & Slidev regression tests",
    runner: "vitest-multi",
    workspaces: [
      {
        dir: "apps/api",
        files: [
          "apps/api/test/critical-rate-limiter.test.ts",
          "apps/api/test/iam-identity-2.0.test.ts",
          "apps/api/test/phase1b1-security-hardening.test.ts",
          "apps/api/test/phase1b2-identity-auth.test.ts",
          "apps/api/test/phase1b3-rbac-authorization.test.ts",
          "apps/api/test/presentation-pairing-service.test.ts",
          "apps/api/test/quick-settings-security.test.ts",
          "apps/api/test/realtime-hardening.test.ts",
          "apps/api/test/session-security.test.ts",
          "apps/api/test/slidev-security-hardening.test.ts",
          "apps/api/test/wave3-realtime-security.test.ts",
        ],
      },
      {
        dir: "packages/core",
        files: ["packages/core/test/settings-rbac-closure.test.ts"],
      },
    ],
  },
  integration: {
    description:
      "Service-backed integration tests (PostgreSQL, Redis, RustFS, TLS, LibreOffice, Slidev)",
    runner: "vitest-multi",
    requiresServices: true,
    workspaces: [
      {
        dir: "apps/api",
        files: [
          "apps/api/test/phase1b2-postgres-integration.test.ts",
          "apps/api/test/phase1b3-postgres-rbac.test.ts",
          "apps/api/test/raffle-postgres.test.ts",
          "apps/api/test/storage-integration.test.ts",
          "apps/api/test/wave4b-durable-jobs.integration.test.ts",
        ],
      },
      {
        dir: "packages/core",
        files: [
          "packages/core/test/cache.test.ts",
          "packages/core/test/event-core.test.ts",
          "packages/core/test/persistence.test.ts",
          "packages/core/test/presentation-persistence.test.ts",
          "packages/core/test/storage-file-repository.test.ts",
          "packages/core/test/tls-integration.test.ts",
        ],
      },
      {
        dir: "modules/live-presentations",
        files: [
          "modules/live-presentations/test/document-converter.test.ts",
          "modules/live-presentations/test/slidev-integration.test.ts",
        ],
      },
    ],
  },
  governance: {
    description:
      "Governance, orchestration, release policy, docs & CI scope tests",
    runner: "governance",
    workspaces: [
      {
        dir: "packages/core",
        files: [
          "packages/core/test/opencode-orchestration.test.ts",
          "packages/core/test/orchestration.test.ts",
          "packages/core/test/release-docs.test.ts",
          "packages/core/test/release-lifecycle.test.ts",
          "packages/core/test/release-semver.test.ts",
        ],
      },
    ],
    nodeTests: ["scripts/ci/scope.test.mjs"],
    validators: [
      "scripts/agents/validate-workflow.mjs",
      "scripts/validate-i18n.mjs",
      "scripts/validate-docs.mjs",
      "scripts/validate-readme-parity.mjs",
    ],
  },
  performance: {
    description: "In-process load, concurrency & benchmark runner tests",
    runner: "performance",
    workspaces: [
      {
        dir: "apps/api",
        files: ["apps/api/test/layer1-hardening-load.test.ts"],
      },
      {
        dir: "modules/live-interactions",
        files: ["modules/live-interactions/test/quiz-v2-load.test.ts"],
      },
    ],
    pythonTests: ["scripts/benchmark/test_benchmark_runner.py"],
  },
  unit: {
    description: "Fast pure unit tests across API, Core, Realtime & Modules",
    runner: "vitest-multi",
    workspaces: [
      {
        dir: "apps/api",
        files: [
          "apps/api/test/api.test.ts",
          "apps/api/test/appearance-3.0.test.ts",
          "apps/api/test/backup-scripts.test.ts",
          "apps/api/test/engagement-access.test.ts",
          "apps/api/test/env-modes.test.ts",
          "apps/api/test/env.test.ts",
          "apps/api/test/error-handler-scope.test.ts",
          "apps/api/test/event-routes.test.ts",
          "apps/api/test/health-status.test.ts",
          "apps/api/test/hybrid-infrastructure.test.ts",
          "apps/api/test/jobs-and-storage-wave4.test.ts",
          "apps/api/test/json-store-integrity.test.ts",
          "apps/api/test/module-management.test.ts",
          "apps/api/test/module-settings.test.ts",
          "apps/api/test/presentation-import.test.ts",
          "apps/api/test/presentation.test.ts",
          "apps/api/test/quiz-v2-routes.test.ts",
          "apps/api/test/raffle.test.ts",
          "apps/api/test/settings-experience.test.ts",
          "apps/api/test/slidev-title-discovery.test.ts",
          "apps/api/test/socket-client-ip.test.ts",
          "apps/api/test/storage-routes-gaps.test.ts",
          "apps/api/test/storage.test.ts",
          "apps/api/test/wave5-observability-performance-certification.test.ts",
        ],
      },
      {
        dir: "packages/core",
        files: [
          "packages/core/test/atomic-json-store.test.ts",
          "packages/core/test/background-jobs.test.ts",
          "packages/core/test/database-config.test.ts",
          "packages/core/test/database-modes.test.ts",
          "packages/core/test/event-core.test.ts",
          "packages/core/test/feature-access.test.ts",
          "packages/core/test/public-url-resolver.test.ts",
          "packages/core/test/redis-config.test.ts",
          "packages/core/test/registry.test.ts",
          "packages/core/test/session-domain-guards.test.ts",
          "packages/core/test/session.test.ts",
          "packages/core/test/storage.test.ts",
          "packages/core/test/wave2-db-cache-engineering.test.ts",
          "packages/core/test/wave3b-closure.test.ts",
        ],
      },
      {
        dir: "packages/realtime",
        files: [
          "packages/realtime/test/envelope.test.ts",
          "packages/realtime/test/lifecycle.test.ts",
          "packages/realtime/test/realtime.test.ts",
        ],
      },
      {
        dir: "modules/crm",
        files: [
          "modules/crm/test/crm-client.test.ts",
          "modules/crm/test/crm-csv.test.ts",
          "modules/crm/test/crm-reports.test.ts",
          "modules/crm/test/crm-rules.test.ts",
          "modules/crm/test/crm-stage.test.ts",
          "modules/crm/test/crm.test.ts",
        ],
      },
      {
        dir: "modules/live-interactions",
        files: [
          "modules/live-interactions/test/cinematic-podium.test.ts",
          "modules/live-interactions/test/live-interaction.test.ts",
          "modules/live-interactions/test/quiz-builder-fields.test.ts",
          "modules/live-interactions/test/quiz-v2-engine.test.ts",
          "modules/live-interactions/test/quiz-v2-experience.test.ts",
          "modules/live-interactions/test/word-cloud-engine.test.ts",
        ],
      },
      {
        dir: "modules/live-presentations",
        files: [
          "modules/live-presentations/test/live-presentation-qa.test.ts",
          "modules/live-presentations/test/live-presentation-service.test.ts",
          "modules/live-presentations/test/presentation.test.ts",
          "modules/live-presentations/test/slidev-metadata-resolver.test.ts",
        ],
      },
      {
        dir: "modules/live-raffle",
        files: [
          "modules/live-raffle/test/live-raffle-service.test.ts",
          "modules/live-raffle/test/raffle.test.ts",
        ],
      },
      {
        dir: "modules/mascot-racer",
        files: [
          "modules/mascot-racer/test/mascot-racer-service.test.ts",
          "modules/mascot-racer/test/race-engine.test.ts",
          "modules/mascot-racer/test/ready-check-v31.test.ts",
        ],
      },
    ],
  },
  "e2e-smoke": {
    description: "Fast critical-path Playwright E2E smoke suite",
    runner: "playwright",
    files: [
      "e2e/r1-infrastructure-smoke.spec.ts",
      "e2e/navigation.spec.ts",
      "e2e/phase1b1-security.spec.ts",
      "e2e/real-integration/core-iam.real.spec.ts",
    ],
  },
  "e2e-full": {
    description:
      "Full Playwright E2E suite (excluding manual evidence/screenshot captures)",
    runner: "playwright",
    files: [],
  },
};

function runVitestWorkspace(dir, files, reportPath) {
  const relFiles = files.map((f) => f.replace(`${dir}/`, ""));
  const args = ["exec", "vitest", "run", ...relFiles];
  if (reportPath) {
    args.push("--reporter=json", `--outputFile=${reportPath}`);
  }
  execFileSync("pnpm", args, {
    cwd: resolve(ROOT, dir),
    stdio: "inherit",
    env: process.env,
  });
}

function main() {
  const suiteName = process.argv[2];
  const jsonMode = process.argv.includes("--json");
  if (!suiteName || !SUITES[suiteName]) {
    console.error(
      `Usage: node scripts/ci/suite-runner.mjs <${Object.keys(SUITES).join("|")}> [--json]`,
    );
    process.exit(1);
  }

  const suite = SUITES[suiteName];
  if (suite.requiresServices) {
    const requiredVars = [
      "MEETSTACK_TEST_DATABASE_URL",
      "MEETSTACK_TEST_REDIS_URL",
      "MEETSTACK_TEST_S3_ENDPOINT",
      "MEETSTACK_TEST_S3_ACCESS_KEY_ID",
      "MEETSTACK_TEST_S3_SECRET_ACCESS_KEY",
    ];
    const missing = requiredVars.filter((v) => !process.env[v]);
    if (missing.length > 0) {
      console.error(
        `[suite:${suiteName}] Missing required service env vars: ${missing.join(", ")}`,
      );
      process.exit(1);
    }
  }

  const reportDir = resolve(ROOT, "reports", "suites", suiteName);
  mkdirSync(reportDir, { recursive: true });
  const startedAt = Date.now();

  if (suite.runner === "vitest") {
    const out = resolve(reportDir, "results.json");
    runVitestWorkspace(
      suite.workspace,
      suite.files,
      jsonMode ? out : undefined,
    );
  } else if (suite.runner === "vitest-multi") {
    for (const ws of suite.workspaces) {
      const slug = ws.dir.replace(/\//g, "_");
      const out = resolve(reportDir, `${slug}.json`);
      runVitestWorkspace(ws.dir, ws.files, jsonMode ? out : undefined);
    }
  } else if (suite.runner === "governance") {
    for (const ws of suite.workspaces) {
      const slug = ws.dir.replace(/\//g, "_");
      const out = resolve(reportDir, `${slug}.json`);
      runVitestWorkspace(ws.dir, ws.files, jsonMode ? out : undefined);
    }
    for (const nt of suite.nodeTests) {
      execFileSync("node", ["--test", nt], { cwd: ROOT, stdio: "inherit" });
    }
    for (const v of suite.validators) {
      execFileSync("node", [v], { cwd: ROOT, stdio: "inherit" });
    }
  } else if (suite.runner === "performance") {
    for (const pt of suite.pythonTests) {
      execFileSync("python3", ["-B", "-m", "unittest", pt], {
        cwd: ROOT,
        stdio: "inherit",
      });
    }
    for (const ws of suite.workspaces) {
      const slug = ws.dir.replace(/\//g, "_");
      const out = resolve(reportDir, `${slug}.json`);
      runVitestWorkspace(ws.dir, ws.files, jsonMode ? out : undefined);
    }
  } else if (suite.runner === "playwright") {
    const args = ["exec", "playwright", "test", ...suite.files];
    execFileSync("pnpm", args, {
      cwd: ROOT,
      stdio: "inherit",
      env: process.env,
    });
  }

  const durationMs = Date.now() - startedAt;
  const summary = {
    suite: suiteName,
    description: suite.description,
    status: "passed",
    durationMs,
  };
  writeFileSync(
    resolve(reportDir, "summary.json"),
    JSON.stringify(summary, null, 2),
  );
  if (jsonMode) {
    console.log(JSON.stringify(summary));
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)
) {
  main();
}
