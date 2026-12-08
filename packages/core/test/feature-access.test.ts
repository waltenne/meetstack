import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEETSTACK_FEATURES,
  FeatureAccessService,
  FeatureCycleError,
  FeatureRegistry,
  SystemCriticalFeatureError,
} from "../src/features/index.js";

describe("FeatureRegistry & FeatureAccessService", () => {
  it("detects circular dependencies in feature definitions", () => {
    expect(
      () =>
        new FeatureRegistry([
          {
            key: "a",
            moduleKey: "a",
            parentKey: null,
            name: "A",
            description: "",
            kind: "module",
            category: "core",
            lifecycleStatus: "STABLE",
            defaultAvailability: "ENABLED",
            dependencies: ["b"],
            isSystemCritical: false,
            routePrefixes: [],
            apiPrefixes: [],
            wsNamespaces: [],
            defaultPermissions: [],
            operations: [],
            version: "1.0.0",
          },
          {
            key: "b",
            moduleKey: "b",
            parentKey: null,
            name: "B",
            description: "",
            kind: "module",
            category: "core",
            lifecycleStatus: "STABLE",
            defaultAvailability: "ENABLED",
            dependencies: ["a"],
            isSystemCritical: false,
            routePrefixes: [],
            apiPrefixes: [],
            wsNamespaces: [],
            defaultPermissions: [],
            operations: [],
            version: "1.0.0",
          },
        ]),
    ).toThrow(FeatureCycleError);
  });

  it("seeds MeetStack modules with expected initial availability", () => {
    const service = new FeatureAccessService({ persistencePath: null });
    expect(service.resolveAccess("catalog").allowed).toBe(true);
    expect(service.resolveAccess("crm").allowed).toBe(false);
    expect(service.resolveAccess("erp").allowed).toBe(false);
    expect(service.resolveAccess("event_management").allowed).toBe(false);
    expect(service.resolveAccess("quiz").allowed).toBe(true);
    expect(service.resolveAccess("word_cloud").allowed).toBe(true);
    expect(service.resolveAccess("settings").isSystemCritical).toBe(true);
  });

  it("enforces parent and dependency hierarchy", () => {
    const service = new FeatureAccessService({ persistencePath: null });
    service.updateConfiguration("live_engagement", {
      availabilityMode: "DISABLED",
      reason: "Disable parent suite",
    });

    const quizDecision = service.resolveAccess("quiz");
    expect(quizDecision.allowed).toBe(false);
    expect(quizDecision.reasonCode).toBe("FEATURE_PARENT_DISABLED");
    expect(quizDecision.blockedByKey).toBe("live_engagement");

    const wcDecision = service.resolveAccess("word_cloud");
    expect(wcDecision.allowed).toBe(false);
    expect(wcDecision.reasonCode).toBe("FEATURE_PARENT_DISABLED");
  });

  it("prevents workspace overrides from bypassing global disable or kill switch", () => {
    const service = new FeatureAccessService({ persistencePath: null });
    service.updateConfiguration("crm", { availabilityMode: "DISABLED" });
    service.setWorkspaceOverride("acme", "crm", {
      availabilityMode: "ENABLED",
    });

    const acmeDecision = service.resolveAccess("crm", { workspaceId: "acme" });
    expect(acmeDecision.allowed).toBe(false);
    expect(acmeDecision.reasonCode).toBe("FEATURE_DISABLED");

    // When globally INTERNAL, workspace override can enable for acme
    service.updateConfiguration("crm", { availabilityMode: "INTERNAL" });
    expect(
      service.resolveAccess("crm", {
        workspaceId: "default",
        isInternalTester: false,
      }).allowed,
    ).toBe(false);
    expect(
      service.resolveAccess("crm", {
        workspaceId: "acme",
        isInternalTester: false,
      }).allowed,
    ).toBe(true);

    // Kill switch overrides everything
    service.setKillSwitch("crm", {
      active: true,
      disablePolicy: "immediate",
      reason: "Emergency incident",
    });
    const killed = service.resolveAccess("crm", {
      workspaceId: "acme",
      isInternalTester: true,
    });
    expect(killed.allowed).toBe(false);
    expect(killed.reasonCode).toBe("FEATURE_KILL_SWITCH_ACTIVE");
  });

  it("protects system-critical modules from disablement or maintenance", () => {
    const service = new FeatureAccessService({ persistencePath: null });
    expect(() =>
      service.updateConfiguration("settings", { availabilityMode: "DISABLED" }),
    ).toThrow(SystemCriticalFeatureError);
    expect(() =>
      service.updateConfiguration("feature_flags", {
        availabilityMode: "MAINTENANCE",
      }),
    ).toThrow(SystemCriticalFeatureError);
  });

  it("supports graceful vs immediate disable for active sessions and rollback", () => {
    const service = new FeatureAccessService({
      persistencePath: null,
      activeSessionsProvider: (key) => (key === "quiz" ? 2 : 0),
    });

    const impact = service.getImpact("quiz");
    expect(impact.activeSessionsCount).toBe(2);
    expect(impact.recommendedDisablePolicy).toBe("graceful");

    service.updateConfiguration("quiz", {
      availabilityMode: "DISABLED",
      disablePolicy: "graceful",
      reason: "Graceful drain",
    });

    // New sessions / nav are blocked, active sessions can continue
    expect(
      service.resolveAccess("quiz", { isActiveSession: false }).allowed,
    ).toBe(false);
    const activeDecision = service.resolveAccess("quiz", {
      isActiveSession: true,
    });
    expect(activeDecision.allowed).toBe(true);
    expect(activeDecision.gracefulActiveSessions).toBe(true);

    // Rollback restores ENABLED
    const restored = service.rollbackFeature("quiz");
    expect(restored.availabilityMode).toBe("ENABLED");
    expect(service.resolveAccess("quiz").allowed).toBe(true);
    expect(
      service.getHistory("quiz").some((e) => e.action === "ROLLBACK"),
    ).toBe(true);
  });

  it("registers all required MeetStack default features", () => {
    const keys = DEFAULT_MEETSTACK_FEATURES.map((f) => f.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "catalog",
        "erp",
        "crm",
        "event_management",
        "live_engagement",
        "presentations",
        "draws",
        "mascot_racer",
        "interactions",
        "quiz",
        "quiz.analytics",
        "quiz.export",
        "word_cloud",
        "documentation",
        "settings",
        "feature_flags",
        "auth",
      ]),
    );
  });
});
