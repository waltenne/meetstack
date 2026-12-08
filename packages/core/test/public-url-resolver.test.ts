import { describe, expect, it } from "vitest";
import { PublicUrlResolver } from "../src/tunnel/public-url-resolver.js";

describe("PublicUrlResolver", () => {
  it.each([
    ["auto", "https://events.example.com"],
    ["named", "https://events.example.com"],
    ["quick", "https://example.trycloudflare.com"],
    ["off", "https://events.example.com"],
  ] as const)("resolves %s mode with explicit public URL", (mode, origin) => {
    const resolver = new PublicUrlResolver({
      mode,
      publicUrl: "https://events.example.com",
      tunnelUrl: "https://example.trycloudflare.com",
    });
    expect(resolver.resolve(" abc123 ")).toBe(`${origin}/session/ABC123`);
  });

  it("handles mode 'off' gracefully without public URL (local mode)", async () => {
    const resolver = new PublicUrlResolver({ mode: "off" });
    expect(resolver.resolve("ABC123")).toBeNull();

    const info = resolver.getEndpointInfo("ABC123");
    expect(info.isPublic).toBe(false);
    expect(info.isLan).toBe(false);
    expect(info.qrAvailable).toBe(false);
    expect(info.url).toBeNull();
    expect(info.message).toContain("Compartilhamento público indisponível");

    // qrCode throws an explicit helpful error
    expect(() => resolver.resolveOrThrow("ABC123")).toThrow("local mode");
    await expect(resolver.qrCode("ABC123")).rejects.toThrow(
      "QR Code unavailable",
    );
  });

  it("supports explicit private LAN IP in mode 'off'", async () => {
    const resolver = new PublicUrlResolver({
      mode: "off",
      lanUrl: "http://192.168.1.50:3000",
    });
    expect(resolver.resolve("ABC123")).toBe(
      "http://192.168.1.50:3000/session/ABC123",
    );

    const info = resolver.getEndpointInfo("ABC123");
    expect(info.isPublic).toBe(false);
    expect(info.isLan).toBe(true);
    expect(info.qrAvailable).toBe(true);

    const qr = await resolver.qrCode("ABC123");
    expect(qr).toMatch(/^data:image\/png;base64,/);
  });

  it("rejects localhost, 127.0.0.1 and loopback addresses as participant URLs", () => {
    expect(() =>
      new PublicUrlResolver({
        lanUrl: "http://localhost:3000",
      }).getEndpointInfo("ABC123"),
    ).toThrow("Localhost");
    expect(() =>
      new PublicUrlResolver({
        lanUrl: "http://127.0.0.1:3000",
      }).getEndpointInfo("ABC123"),
    ).toThrow("Localhost");
  });

  it("uses assigned tunnel URL in auto and handles missing tunnel in quick mode", () => {
    const autoResolver = new PublicUrlResolver({
      mode: "auto",
      tunnelUrl: "https://example.trycloudflare.com",
    });
    expect(autoResolver.resolve("ABC123")).toBe(
      "https://example.trycloudflare.com/session/ABC123",
    );

    const quickWithoutUrl = new PublicUrlResolver({
      mode: "quick",
    });
    expect(quickWithoutUrl.resolve("ABC123")).toBeNull();
    const info = quickWithoutUrl.getEndpointInfo("ABC123");
    expect(info.qrAvailable).toBe(false);
  });

  it.each([
    "http://events.example.com",
    "https://localhost",
    "https://api",
    "https://api.internal",
    "https://meetstack.local",
    "https://localhost.",
    "https://127.0.0.1",
    "https://10.0.0.2",
    "https://[::1]",
    "https://127.0.0.1.nip.io",
    "https://user:password@events.example.com",
    "https://events.example.com?token=secret",
    "https://events.example.com/#admin",
    "https://events.example.com/admin",
    "https://events.example.com:3001",
    "not a URL",
  ])("rejects unsafe origin %s", (publicUrl) => {
    expect(() =>
      new PublicUrlResolver({ mode: "auto", publicUrl }).getEndpointInfo(
        "ABC123",
      ),
    ).toThrow();
  });

  it("generates PNG and SVG QR codes when public URL is configured", async () => {
    const resolver = new PublicUrlResolver({
      mode: "named",
      publicUrl: "https://events.example.com",
    });
    expect(await resolver.qrCode("ABC123")).toMatch(/^data:image\/png;base64,/);
    expect(await resolver.qrCode("ABC123", "svg")).toContain("<svg");
  });
});
