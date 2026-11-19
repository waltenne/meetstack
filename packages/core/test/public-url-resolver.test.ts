import { describe, expect, it } from "vitest";
import { PublicUrlResolver } from "../src/tunnel/public-url-resolver.js";

describe("PublicUrlResolver", () => {
  it.each([
    ["auto", "https://events.example.com"],
    ["named", "https://events.example.com"],
    ["quick", "https://example.trycloudflare.com"],
    ["off", "https://events.example.com"],
  ] as const)("resolves %s mode", (mode, origin) => {
    const resolver = new PublicUrlResolver({
      mode,
      publicUrl: "https://events.example.com",
      tunnelUrl: "https://example.trycloudflare.com",
    });
    expect(resolver.resolve(" abc123 ")).toBe(`${origin}/session/ABC123`);
  });

  it("uses assigned tunnel URL in auto and never falls back to an internal address", () => {
    expect(
      new PublicUrlResolver({
        tunnelUrl: "https://example.trycloudflare.com",
      }).resolve("ABC123"),
    ).toBe("https://example.trycloudflare.com/session/ABC123");
    expect(() => new PublicUrlResolver().resolve("ABC123")).toThrow(
      "not configured",
    );
    expect(() =>
      new PublicUrlResolver({
        mode: "off",
        tunnelUrl: "https://example.trycloudflare.com",
      }).resolve("ABC123"),
    ).toThrow("not configured");
    expect(() =>
      new PublicUrlResolver({
        mode: "quick",
        publicUrl: "https://events.example.com",
      }).resolve("ABC123"),
    ).toThrow("not configured");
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
      new PublicUrlResolver({ publicUrl }).resolve("ABC123"),
    ).toThrow();
  });

  it("rejects invalid session codes and generates PNG/SVG QR output", async () => {
    const resolver = new PublicUrlResolver({
      publicUrl: "https://events.example.com",
    });
    expect(() => resolver.resolve("../../admin")).toThrow();
    expect(await resolver.qrCode("ABC123")).toMatch(/^data:image\/png;base64,/);
    expect(await resolver.qrCode("ABC123", "svg")).toContain("<svg");
    await expect(
      new PublicUrlResolver({ publicUrl: "https://localhost" }).qrCode(
        "ABC123",
      ),
    ).rejects.toThrow();
  });
});
