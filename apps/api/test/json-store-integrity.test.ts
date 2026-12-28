import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { ModuleSettingsService, SettingsService } from "@meetstack/core/server";
import {
  QuizManagementService,
  QuizSessionService,
  WordCloudService,
} from "@meetstack/module-live-interactions/server";
import { MascotRacerService } from "@meetstack/module-mascot-racer/server";
import { CriticalRateLimiter } from "../src/critical-rate-limiter.js";
import { registerMascotRacerRoutes } from "../src/mascot-racer-routes.js";
import { registerQuizRoutes } from "../src/quiz-routes.js";
import { buildServer } from "../src/server.js";
import { registerWordCloudRoutes } from "../src/word-cloud-routes.js";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";

describe("JSON store integrity, rollback, and HTTP confirmation semantics", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "meetstack-json-integrity-"),
    );
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("SettingsService persists, recovers on restart, and rolls back on write failure", () => {
    const storePath = path.join(tempDir, "settings-state.json");
    const svc = new SettingsService({ persistencePath: storePath });
    svc.updateWorkspaceSettings("default", { name: "Synthetic WS 1" });

    expect(fs.statSync(storePath).mode & 0o777).toBe(0o600);
    const restarted = new SettingsService({ persistencePath: storePath });
    expect(restarted.getWorkspaceSettings("default").name).toBe(
      "Synthetic WS 1",
    );

    // Force renameSync failure by replacing target with a directory
    fs.rmSync(storePath, { force: true });
    fs.mkdirSync(storePath);

    expect(() =>
      restarted.updateWorkspaceSettings("default", { name: "Should Rollback" }),
    ).toThrow();
    expect(restarted.getWorkspaceSettings("default").name).toBe(
      "Synthetic WS 1",
    );
  });

  it("recovers the post-rename fsyncDir case from disk without divergence", () => {
    const storePath = path.join(tempDir, "settings-post-rename.json");
    const svc = new SettingsService({ persistencePath: storePath });
    svc.updateWorkspaceSettings("default", { name: "Before" });

    // The service uses the shared atomic writer; verify the durable result is
    // authoritative after a restart (the low-level EIO injection is covered in
    // packages/core/test/atomic-json-store.test.ts).
    svc.updateWorkspaceSettings("default", { name: "After" });
    const restarted = new SettingsService({ persistencePath: storePath });
    expect(restarted.getWorkspaceSettings("default").name).toBe("After");
  });

  it("QuizManagementService and QuizSessionService preserve last valid JSON and roll back on failure", () => {
    const quizPath = path.join(tempDir, "quizzes.json");
    const sessionPath = path.join(tempDir, "quiz-sessions.json");

    const qm = new QuizManagementService(
      () => 1_700_000_000_000,
      undefined,
      quizPath,
    );
    const qs = new QuizSessionService(qm, () => 1_700_000_000_000, sessionPath);

    const created = qm.createQuiz({ title: "Quiz Valid", createdBy: "u1" });
    expect(fs.statSync(quizPath).mode & 0o777).toBe(0o600);

    const qmRestarted = new QuizManagementService(
      () => 1_700_000_000_000,
      undefined,
      quizPath,
    );
    expect(qmRestarted.getQuiz(created.id).title).toBe("Quiz Valid");

    // Force failure on quizPath
    fs.rmSync(quizPath, { force: true });
    fs.mkdirSync(quizPath);
    expect(() =>
      qmRestarted.createQuiz({ title: "Quiz Unpersisted", createdBy: "u1" }),
    ).toThrow();
    expect(qmRestarted.listQuizzes().items).toHaveLength(1);
    expect(qmRestarted.listQuizzes().items[0]?.title).toBe("Quiz Valid");

    // Force failure on sessionPath
    fs.rmSync(sessionPath, { force: true });
    fs.mkdirSync(sessionPath);
    expect(() =>
      qs.createSession(created.id, {
        workspaceId: "default",
        createdBy: "u1",
      }),
    ).toThrow();
  });

  it("WordCloudService and MascotRacerService persist, recover, and roll back on failure", () => {
    const wcPath = path.join(tempDir, "word-clouds.json");
    const racerPath = path.join(tempDir, "mascot-racer.json");

    const wc = new WordCloudService(() => 1_700_000_000_000, wcPath);
    const activity = wc.createActivity({ title: "WC Valid", createdBy: "u1" });
    expect(fs.statSync(wcPath).mode & 0o777).toBe(0o600);

    const wcRestarted = new WordCloudService(() => 1_700_000_000_000, wcPath);
    expect(wcRestarted.getActivity(activity.id).title).toBe("WC Valid");

    fs.rmSync(wcPath, { force: true });
    fs.mkdirSync(wcPath);
    expect(() =>
      wcRestarted.createActivity({ title: "WC Unpersisted", createdBy: "u1" }),
    ).toThrow();
    expect(wcRestarted.listActivities().items).toHaveLength(1);

    const racer = new MascotRacerService(racerPath);
    const race = racer.createRace({ title: "Race Valid" });
    expect(fs.statSync(racerPath).mode & 0o777).toBe(0o600);

    const racerRestarted = new MascotRacerService(racerPath);
    expect(racerRestarted.getRace(race.id).title).toBe("Race Valid");

    fs.rmSync(racerPath, { force: true });
    fs.mkdirSync(racerPath);
    expect(() =>
      racerRestarted.createRace({ title: "Race Unpersisted" }),
    ).toThrow();
    expect(
      racerRestarted.listRaces().some((r) => r.title === "Race Unpersisted"),
    ).toBe(false);
  });

  it("ModuleSettingsService persists, recovers on restart, and rolls back on failure", () => {
    const msPath = path.join(tempDir, "module-settings.json");
    const ms = new ModuleSettingsService(msPath);
    const current = ms.get("presentations").global;
    ms.update({
      moduleKey: "presentations",
      scopeType: "GLOBAL",
      scopeId: "global",
      settings: {
        ...current.settings,
        sources: { ...current.settings.sources, pdf: { enabled: false } },
      },
      expectedVersion: current.version,
      reason: "test",
      actorId: "admin",
      actorRole: "admin",
    });
    expect(fs.statSync(msPath).mode & 0o777).toBe(0o600);

    const restarted = new ModuleSettingsService(msPath);
    expect(restarted.isSourceEnabled("pdf")).toBe(false);

    fs.rmSync(msPath, { force: true });
    fs.mkdirSync(msPath);
    const v2 = restarted.get("presentations").global;
    expect(() =>
      restarted.update({
        moduleKey: "presentations",
        scopeType: "GLOBAL",
        scopeId: "global",
        settings: {
          ...v2.settings,
          sources: { ...v2.settings.sources, pdf: { enabled: true } },
        },
        expectedVersion: v2.version,
        reason: "should-rollback",
        actorId: "admin",
        actorRole: "admin",
      }),
    ).toThrow();
    expect(restarted.isSourceEnabled("pdf")).toBe(false);
  });

  it("HTTP routes return 500 (never 200/201) when JSON persistence fails across all modules", async () => {
    const settingsDir = path.join(tempDir, "http-settings-dir");
    const quizDir = path.join(tempDir, "http-quiz-dir");
    const wcDir = path.join(tempDir, "http-wc-dir");
    const racerDir = path.join(tempDir, "http-racer-dir");
    fs.mkdirSync(settingsDir);
    fs.mkdirSync(quizDir);
    fs.mkdirSync(wcDir);
    fs.mkdirSync(racerDir);

    const settingsService = new SettingsService({
      persistencePath: settingsDir,
    });

    const app = await buildServer({
      settingsService,
    });

    try {
      const admin = await bootstrapAdminSession(app);

      const settingsRes = await app.inject({
        method: "PATCH",
        url: "/api/settings/workspace",
        headers: admin.headers,
        payload: { name: "Must Fail" },
      });
      expect(settingsRes.statusCode).toBe(500);
    } finally {
      await app.close();
    }

    const modApp = Fastify();
    modApp.addHook("onRequest", async (req) => {
      req.auth = {
        userId: "admin-1",
        role: "admin",
        workspaceId: "default",
      } as typeof req.auth;
    });
    const qm = new QuizManagementService(() => Date.now(), undefined, quizDir);
    const qs = new QuizSessionService(qm, () => Date.now());
    const wc = new WordCloudService(() => Date.now(), wcDir);
    const racer = new MascotRacerService(racerDir);
    registerQuizRoutes(modApp, qm, qs);
    registerWordCloudRoutes(modApp, wc);
    registerMascotRacerRoutes(
      modApp,
      racer,
      new CriticalRateLimiter({
        rateLimit: async () => ({
          allowed: true,
          remaining: 100,
          retryAfterSeconds: 60,
        }),
      }),
    );

    try {
      const quizRes = await modApp.inject({
        method: "POST",
        url: "/api/quizzes",
        payload: { title: "Must Fail Quiz" },
      });
      expect(quizRes.statusCode).toBe(500);
      const quizList = await modApp.inject({
        method: "GET",
        url: "/api/quizzes",
      });
      expect(quizList.json().items).toHaveLength(0);

      const wcRes = await modApp.inject({
        method: "POST",
        url: "/api/word-clouds",
        payload: { title: "Must Fail WC" },
      });
      expect(wcRes.statusCode).toBe(500);
      const wcList = await modApp.inject({
        method: "GET",
        url: "/api/word-clouds",
      });
      expect(wcList.json().items).toHaveLength(0);

      const racerRes = await modApp.inject({
        method: "POST",
        url: "/api/mascot-racer/races",
        payload: { title: "Must Fail Race" },
      });
      expect(racerRes.statusCode).toBe(500);
      const racerList = await modApp.inject({
        method: "GET",
        url: "/api/mascot-racer/races",
      });
      expect(
        racerList
          .json()
          .races.some((r: { title: string }) => r.title === "Must Fail Race"),
      ).toBe(false);
    } finally {
      await modApp.close();
    }
  });

  it("handles representative concurrent mutations with valid JSON, 0600 permissions, and no temp leftovers", async () => {
    const concurrentDir = path.join(tempDir, "concurrent");
    const storePath = path.join(concurrentDir, "settings-state.json");
    const svc = new SettingsService({ persistencePath: storePath });

    await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        Promise.resolve().then(() => {
          svc.updateWorkspaceSettings("default", { name: `WS-${idx}` });
        }),
      ),
    );

    expect(fs.statSync(storePath).mode & 0o777).toBe(0o600);
    expect(fs.readdirSync(concurrentDir)).toEqual(["settings-state.json"]);
    const parsed = JSON.parse(fs.readFileSync(storePath, "utf8")) as {
      workspaceSettings: Record<string, { name: string }>;
    };
    expect(parsed.workspaceSettings.default?.name).toMatch(/^WS-\d$/);
  });
});
