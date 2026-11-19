import { describe, it, expect } from "vitest";
import {
  RealtimeEnvelopeSchema,
  SessionSchema,
  ToolManifestSchema,
} from "../src/index.js";

describe("Contracts & Schemas Validation", () => {
  it("should validate a correct ToolManifest", () => {
    const valid = {
      id: "my-test-tool",
      name: "My Test Tool",
      description: "A tool that does amazing things for meetups",
      version: "1.0.0",
      category: "engagement",
      icon: "Sparkles",
      status: "available",
      routes: [{ path: "/tools/my-test-tool", label: "Home" }],
      capabilities: ["realtime_sync"],
      runtime: { backend: true, realtime: true },
      permissions: ["tool:access"],
    };

    const parsed = ToolManifestSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("should fail validation on uppercase or malformed tool id", () => {
    const invalid = {
      id: "My_Bad_Tool_ID!",
      name: "Bad",
      description: "Invalid ID",
      version: "1.0.0",
      category: "engagement",
      icon: "Icon",
      routes: [{ path: "/bad", label: "Bad" }],
      runtime: { backend: true, realtime: false },
    };

    const parsed = ToolManifestSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });

  it("should validate session schemas", () => {
    const sessionData = {
      id: "11111111-2222-3333-4444-555555555555",
      publicCode: "ABC234",
      toolId: "live-raffle",
      status: "active",
      createdAt: new Date().toISOString(),
      version: 1,
    };

    const parsed = SessionSchema.safeParse(sessionData);
    expect(parsed.success).toBe(true);
  });

  it("should validate realtime envelopes", () => {
    const envelope = {
      id: "11111111-2222-3333-4444-555555555555",
      sessionId: "22222222-3333-4444-5555-666666666666",
      toolId: "live-raffle",
      event: "raffle:winner_announced",
      payload: { winnerName: "Lucas" },
      timestamp: Date.now(),
      version: 1,
      producerRole: "host",
    };

    const parsed = RealtimeEnvelopeSchema.safeParse(envelope);
    expect(parsed.success).toBe(true);
  });
});
