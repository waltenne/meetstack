import { describe, expect, it } from "vitest";
import {
  classifyLocalAvailability,
  createConnectivityStabilizer,
} from "../connectivity-state.js";

describe("classifyLocalAvailability", () => {
  it("distinguishes external offline with LAN available from server_unavailable", () => {
    const lanUp = classifyLocalAvailability({
      browserOnline: false,
      localServerReachable: true,
      authStatus: "authenticated",
    });
    expect(lanUp.state).toBe("offline_external_lan_available");

    const lanDown = classifyLocalAvailability({
      browserOnline: true,
      localServerReachable: false,
      authStatus: "authenticated",
    });
    expect(lanDown.state).toBe("server_unavailable");
  });

  it("reports reconnecting and session_expired accurately", () => {
    expect(
      classifyLocalAvailability({
        browserOnline: true,
        localServerReachable: true,
        reconnecting: true,
        authStatus: "authenticated",
      }).state,
    ).toBe("reconnecting");

    expect(
      classifyLocalAvailability({
        browserOnline: true,
        localServerReachable: true,
        authStatus: "session_expired",
      }).state,
    ).toBe("session_expired");
  });
});

describe("createConnectivityStabilizer", () => {
  it("suppresses transient reconnecting flaps shorter than hysteresis threshold", () => {
    const stabilizer = createConnectivityStabilizer(500, "online_local");
    expect(stabilizer.update("reconnecting", 1000)).toBe("online_local");
    expect(stabilizer.update("reconnecting", 1300)).toBe("online_local");
    expect(stabilizer.update("reconnecting", 1500)).toBe("reconnecting");
    // Recovery is immediate
    expect(stabilizer.update("online_local", 1510)).toBe("online_local");
  });

  it("applies session_expired immediately without waiting for hysteresis", () => {
    const stabilizer = createConnectivityStabilizer(500, "online_local");
    expect(stabilizer.update("session_expired", 1000)).toBe("session_expired");
  });
});
