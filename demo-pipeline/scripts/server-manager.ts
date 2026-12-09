import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
export const DEMO_ROOT = path.resolve(__dirname, "..");

export const DEMO_API_PORT = Number(process.env.DEMO_API_PORT || 3091);
export const DEMO_WEB_PORT = Number(process.env.DEMO_WEB_PORT || 5191);
export const DEMO_API_URL = `http://127.0.0.1:${DEMO_API_PORT}`;
export const DEMO_WEB_URL = `http://127.0.0.1:${DEMO_WEB_PORT}`;
export const DEMO_STATE_DIR = "/tmp/meetstack-demo-state";

export interface DemoServers {
  apiUrl: string;
  webUrl: string;
  stop: () => Promise<void>;
}

async function waitForHttp(url: string, timeoutMs = 30000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url} after ${timeoutMs}ms`);
}

function cleanEnvForInMemory(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.DATABASE_URL;
  delete env.REDIS_URL;
  delete env.S3_ENDPOINT;
  delete env.S3_BUCKET;
  delete env.S3_ACCESS_KEY;
  delete env.S3_SECRET_KEY;
  return env;
}

export async function startDemoServers(): Promise<DemoServers> {
  fs.rmSync(DEMO_STATE_DIR, { recursive: true, force: true });
  fs.mkdirSync(DEMO_STATE_DIR, { recursive: true });

  const apiEntry = path.join(REPO_ROOT, "apps/api/dist/index.js");
  if (!fs.existsSync(apiEntry)) {
    throw new Error(
      `API build not found at ${apiEntry}. Run 'pnpm build' at repo root first.`,
    );
  }

  const baseEnv = cleanEnvForInMemory();
  const apiEnv: NodeJS.ProcessEnv = {
    ...baseEnv,
    NODE_ENV: "development",
    HOST: "127.0.0.1",
    PORT: String(DEMO_API_PORT),
    STORAGE_MODE: "off",
    TUNNEL_MODE: "off",
    RATE_LIMIT_MAX: "10000",
    PUBLIC_URL: DEMO_WEB_URL,
    MEETSTACK_QUIZ_STORE: path.join(DEMO_STATE_DIR, "quizzes.json"),
    MEETSTACK_QUIZ_SESSIONS_STORE: path.join(
      DEMO_STATE_DIR,
      "quiz-sessions.json",
    ),
    MEETSTACK_WC_STORE: path.join(DEMO_STATE_DIR, "word-clouds.json"),
    MEETSTACK_RACER_STORE: path.join(DEMO_STATE_DIR, "mascot-racer.json"),
    MEETSTACK_FEATURES_STORE: path.join(DEMO_STATE_DIR, "features-state.json"),
    MEETSTACK_SETTINGS_STORE: path.join(DEMO_STATE_DIR, "settings-state.json"),
    MEETSTACK_MODULE_SETTINGS_STORE: path.join(
      DEMO_STATE_DIR,
      "module-settings.json",
    ),
  };

  const apiProc: ChildProcess = spawn(process.execPath, [apiEntry], {
    cwd: REPO_ROOT,
    env: apiEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  apiProc.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    if (text.includes("Error") || text.includes("FATAL")) {
      process.stderr.write(`[demo-api] ${text}`);
    }
  });

  await waitForHttp(`${DEMO_API_URL}/health`, 30000);

  const webEnv: NodeJS.ProcessEnv = {
    ...baseEnv,
    VITE_API_URL: DEMO_API_URL,
  };

  const webProc: ChildProcess = spawn(
    "pnpm",
    [
      "--filter",
      "@meetstack/web",
      "preview",
      "--host",
      "127.0.0.1",
      "--port",
      String(DEMO_WEB_PORT),
      "--strictPort",
    ],
    {
      cwd: REPO_ROOT,
      env: webEnv,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  webProc.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    if (text.includes("Error") || text.includes("EADDRINUSE")) {
      process.stderr.write(`[demo-web] ${text}`);
    }
  });

  await waitForHttp(`${DEMO_WEB_URL}/`, 30000);

  const stop = async () => {
    const killProc = (proc: ChildProcess) =>
      new Promise<void>((resolve) => {
        if (proc.exitCode !== null || proc.killed) {
          resolve();
          return;
        }
        proc.once("exit", () => resolve());
        proc.kill("SIGTERM");
        setTimeout(() => {
          if (proc.exitCode === null) proc.kill("SIGKILL");
          resolve();
        }, 3000);
      });

    await Promise.all([killProc(webProc), killProc(apiProc)]);
  };

  return {
    apiUrl: DEMO_API_URL,
    webUrl: DEMO_WEB_URL,
    stop,
  };
}
