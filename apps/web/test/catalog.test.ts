import { describe, it, expect } from "vitest";
import { livePresentationsManifest } from "@meetstack/module-live-presentations/manifest";
import { liveRaffleManifest } from "@meetstack/module-live-raffle/manifest";

describe("Web App - Tool Manifest Registration & Discovery", () => {
  it("should have both live-presentations and live-raffle manifests available", () => {
    expect(livePresentationsManifest.id).toBe("live-presentations");
    expect(livePresentationsManifest.category).toBe("presentation");
    expect(livePresentationsManifest.routes.length).toBeGreaterThanOrEqual(1);

    expect(liveRaffleManifest.id).toBe("live-raffle");
    expect(liveRaffleManifest.category).toBe("engagement");
    expect(liveRaffleManifest.routes.length).toBeGreaterThanOrEqual(1);
  });

  it("should declare required capabilities for offline presentation and secure raffle", () => {
    expect(livePresentationsManifest.capabilities).toContain("offline_capable");
    expect(livePresentationsManifest.capabilities).toContain("remote_control");

    expect(liveRaffleManifest.capabilities).toContain(
      "cryptographic_randomness",
    );
    expect(liveRaffleManifest.capabilities).toContain("deferred_reveal");
  });
});
