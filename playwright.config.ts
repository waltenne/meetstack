import {
  defineConfig,
  devices,
  type PlaywrightTestConfig,
} from "@playwright/test";

const e2eApiPort = Number(process.env.E2E_API_PORT || 3101);
const e2eWebPort = Number(process.env.E2E_WEB_PORT || 5174);
const e2eApiUrl = `http://localhost:${e2eApiPort}`;
const e2eWebUrl = `http://localhost:${e2eWebPort}`;
const externalServers = process.env.E2E_EXTERNAL_SERVERS === "1";
const parseNonNegativeInt = (name: string, fallback: number) => {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new Error(`${name} must be a non-negative integer; received ${raw}`);
  }
  return Number(raw);
};
if (
  process.env.CI &&
  externalServers &&
  (!process.env.E2E_WEB_PORT || !process.env.E2E_API_PORT)
) {
  throw new Error(
    "External E2E runs in CI require E2E_WEB_PORT and E2E_API_PORT; use the R2 runner.",
  );
}
const testTimeout = parseNonNegativeInt("PW_TEST_TIMEOUT", 30_000);
const workers = parseNonNegativeInt("PW_WORKERS", 1);
if (workers < 1) {
  throw new Error(`PW_WORKERS must be a positive integer; received ${workers}`);
}
const retries = parseNonNegativeInt("PW_RETRIES", process.env.CI ? 2 : 0);
const reporter = process.env.PW_REPORTER === "line" ? "line" : "list";
const configuredReporter: NonNullable<PlaywrightTestConfig["reporter"]> =
  process.env.PW_JUNIT === "1"
    ? [
        ["line"],
        [
          "junit",
          {
            outputFile:
              process.env.PLAYWRIGHT_JUNIT_OUTPUT_NAME ||
              "test-results/r2-results.xml",
          },
        ],
      ]
    : reporter;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/*-evidence.spec.ts", "**/*-screenshots.spec.ts"],
  fullyParallel: true,
  timeout: testTimeout,
  forbidOnly: !!process.env.CI,
  retries,
  workers,
  grep: process.env.PW_GREP ? new RegExp(process.env.PW_GREP) : undefined,
  grepInvert: process.env.PW_GREP_INVERT
    ? new RegExp(process.env.PW_GREP_INVERT)
    : undefined,
  reporter: configuredReporter,
  use: {
    baseURL: e2eWebUrl,
    trace: externalServers ? "on" : "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: externalServers
    ? undefined
    : [
        {
          command: `PORT=${e2eApiPort} CORS_ORIGIN=${e2eWebUrl} node apps/api/dist/index.js`,
          url: `${e2eApiUrl}/health/live`,
          reuseExistingServer: !process.env.CI && !process.env.E2E_ISOLATED,
          timeout: 30000,
        },
        {
          command: `VITE_API_URL=${e2eApiUrl} pnpm --filter @meetstack/web preview --port ${e2eWebPort}`,
          port: e2eWebPort,
          reuseExistingServer: !process.env.CI && !process.env.E2E_ISOLATED,
          timeout: 30000,
        },
      ],
});
