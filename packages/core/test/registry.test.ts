import { describe, it, expect, beforeEach } from "vitest";
import {
  DuplicateModuleError,
  InvalidManifestError,
  ModuleNotFoundError,
  ModuleRegistry,
} from "../src/index.js";
import { ToolManifest } from "@meetstack/contracts";

describe("MeetStack Core - ModuleRegistry", () => {
  let registry: ModuleRegistry;

  const validManifest1: ToolManifest = {
    id: "live-presentations",
    name: "Live Presentations",
    description: "Apresentações interativas com sincronização de telão e notas",
    version: "0.1.0",
    category: "presentation",
    icon: "Presentation",
    status: "beta",
    routes: [
      {
        path: "/tools/live-presentations",
        label: "Visão Geral",
        public: true,
      },
    ],
    capabilities: ["offline_capable", "realtime_sync"],
    runtime: {
      backend: true,
      realtime: true,
      database: false,
      cache: false,
    },
    permissions: ["presentation:control"],
  };

  const validManifest2: ToolManifest = {
    id: "live-raffle",
    name: "Live Raffle",
    description:
      "Sorteios interativos com telão dinâmico e código de 6 caracteres",
    version: "0.1.0",
    category: "engagement",
    icon: "Gift",
    status: "available",
    routes: [
      {
        path: "/tools/live-raffle",
        label: "Visão Geral",
        public: true,
      },
    ],
    capabilities: ["cryptographic_randomness", "deferred_reveal"],
    runtime: {
      backend: true,
      realtime: true,
      database: false,
      cache: true,
    },
    permissions: ["raffle:draw"],
  };

  beforeEach(() => {
    registry = new ModuleRegistry();
  });

  it("should successfully register valid tool manifests", () => {
    registry.register(validManifest1);
    registry.register(validManifest2);

    expect(registry.size).toBe(2);
    expect(registry.has("live-presentations")).toBe(true);
    expect(registry.has("live-raffle")).toBe(true);
    expect(registry.get("live-presentations")?.name).toBe("Live Presentations");
    expect(registry.get("live-raffle")?.name).toBe("Live Raffle");
  });

  it("should reject duplicate module registrations with DuplicateModuleError", () => {
    registry.register(validManifest1);

    expect(() => {
      registry.register({ ...validManifest1, name: "Duplicate Test" });
    }).toThrow(DuplicateModuleError);
  });

  it("should reject invalid manifests missing required fields with InvalidManifestError", () => {
    const invalidManifest = {
      id: "invalid_id_with_underscores_and_invalid_chars!",
      name: "Bad",
      // missing description, version, routes, etc.
    } as unknown as ToolManifest;

    expect(() => {
      registry.register(invalidManifest);
    }).toThrow(InvalidManifestError);
  });

  it("should reject manifest with empty routes array", () => {
    const noRoutes = {
      ...validManifest1,
      id: "no-routes-module",
      routes: [],
    };

    expect(() => {
      registry.register(noRoutes);
    }).toThrow(InvalidManifestError);
  });

  it("should filter modules by category and status correctly", () => {
    registry.register(validManifest1); // category: presentation, status: beta
    registry.register(validManifest2); // category: engagement, status: available

    const presentationTools = registry.findByCategory("presentation");
    expect(presentationTools).toHaveLength(1);
    expect(presentationTools[0]?.id).toBe("live-presentations");

    const availableTools = registry.findByStatus("available");
    expect(availableTools).toHaveLength(1);
    expect(availableTools[0]?.id).toBe("live-raffle");
  });

  it("should throw ModuleNotFoundError when getOrThrow is called for non-existent module", () => {
    expect(() => {
      registry.getOrThrow("non-existent-tool");
    }).toThrow(ModuleNotFoundError);
  });
});
