import { describe, it, expect } from "vitest";
import {
  createRealtimeEnvelope,
  RealtimeChannels,
  validateRealtimeEnvelope,
} from "../src/index.js";

describe("Realtime Channels & Envelopes", () => {
  it("should format session room channel names correctly", () => {
    const sessionId = "11111111-2222-4333-8444-555555555555";
    expect(RealtimeChannels.session(sessionId)).toBe(`session:${sessionId}`);
    expect(RealtimeChannels.sessionRole(sessionId, "host")).toBe(
      `session:${sessionId}:host`,
    );
    expect(RealtimeChannels.sessionRole(sessionId, "screen")).toBe(
      `session:${sessionId}:screen`,
    );
    expect(RealtimeChannels.participant(sessionId, "p-123")).toBe(
      `session:${sessionId}:p:p-123`,
    );
  });

  it("should create and validate realtime envelopes", () => {
    const envelope = createRealtimeEnvelope({
      sessionId: "11111111-2222-4333-8444-555555555555",
      toolId: "live-presentations",
      event: "slide:changed",
      payload: { slideIndex: 3 },
      producerRole: "host",
    });

    expect(envelope.id).toBeDefined();
    expect(envelope.sessionId).toBe("11111111-2222-4333-8444-555555555555");
    expect(envelope.toolId).toBe("live-presentations");
    expect(envelope.event).toBe("slide:changed");
    expect(envelope.timestamp).toBeTypeOf("number");
    expect(envelope.producerRole).toBe("host");

    const validated = validateRealtimeEnvelope(envelope);
    expect(validated.id).toBe(envelope.id);
  });
});
