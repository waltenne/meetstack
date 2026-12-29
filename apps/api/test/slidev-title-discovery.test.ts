import { afterEach, describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import { S3StorageAdapter } from "@meetstack/core/server";
import { normalizePresentationDeck } from "@meetstack/contracts";
import { buildServer } from "../src/server.js";

function storedZip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const data = Buffer.from(content);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(centrals.length, 8);
  eocd.writeUInt16LE(centrals.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const apps: ReturnType<typeof buildServer>[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

async function setupSlidevApp() {
  const storage = new S3StorageAdapter({
    bucket: "test-slidev-title",
    region: "us-east-1",
  });
  vi.spyOn(storage, "upload").mockImplementation(async (key, body) => {
    if (body instanceof Readable) for await (const chunk of body) void chunk;
    return { key, etag: undefined };
  });
  vi.spyOn(storage, "delete").mockResolvedValue();
  const app = buildServer({ storage });
  apps.push(app);

  const bootstrap = await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: {
      name: "Admin Test",
      email: "admin@test.local",
      password: "admin-password-123",
    },
  });
  expect(bootstrap.statusCode).toBe(201);
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "admin@test.local", password: "admin-password-123" },
    headers: { authorization: `Bearer ${bootstrap.json().csrfToken}` },
  });
  expect(login.statusCode).toBe(200);
  const cookie = login.headers["set-cookie"];
  const adminAuth = {
    cookie: Array.isArray(cookie) ? cookie[0] : (cookie ?? ""),
    "x-csrf-token": login.json().csrfToken as string,
  };

  const current = await app.inject({
    method: "GET",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
  });
  const settings = structuredClone(current.json().global.settings);
  settings.sources.slidev.enabled = true;
  const updated = await app.inject({
    method: "PUT",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
    payload: {
      settings,
      reason: "Enable slidev for title discovery certification",
      expectedVersion: current.json().global.version,
    },
  });
  expect(updated.statusCode).toBe(200);
  return { app, adminAuth };
}

async function makeZip(files: Record<string, string>): Promise<Buffer> {
  return storedZip(files);
}

describe("Slidev Automatic Title Discovery (API integration)", () => {
  it("uses manual title when explicitly provided", async () => {
    const { app, adminAuth } = await setupSlidevApp();
    const payload = await makeZip({
      "dist/index.html":
        "<html><head><title>HTML Title - Slidev</title></head><body></body></html>",
      "dist/assets/index.js": "export {};",
      "manifest.json": JSON.stringify({
        schemaVersion: "1.0.0",
        title: "Manifest Title",
        slideCount: 2,
      }),
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/slidev?title=Manual%20Override",
      headers: { ...adminAuth, "content-type": "application/zip" },
      payload,
    });
    expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
    expect(res.json().deck.title).toBe("Manual Override");
  });

  it("extracts HTML <title> when manifest is absent", async () => {
    const { app, adminAuth } = await setupSlidevApp();
    const payload = await makeZip({
      "dist/index.html":
        "<html><head><title>Arquitetura Cloud Native - Slidev</title></head><body></body></html>",
      "dist/assets/index.js": "export {};",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/slidev?filename=slide2.zip",
      headers: { ...adminAuth, "content-type": "application/zip" },
      payload,
    });
    expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
    expect(res.json().deck.title).toBe("Arquitetura Cloud Native");
    expect(res.json().slidev.titleSource).toBe("html-title");
  });

  it("falls back to normalized filename when manifest and HTML title are generic", async () => {
    const { app, adminAuth } = await setupSlidevApp();
    const payload = await makeZip({
      "dist/index.html":
        "<html><head><title>Slidev</title></head><body></body></html>",
      "dist/assets/index.js": "export {};",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/slidev?filename=observabilidade-moderna.zip",
      headers: { ...adminAuth, "content-type": "application/zip" },
      payload,
    });
    expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
    expect(res.json().deck.title).toBe("Observabilidade moderna");
    expect(res.json().slidev.titleSource).toBe("filename");
  });

  it("handles invalid manifest metadata and sanitizes XSS/HTML payloads", async () => {
    const { app, adminAuth } = await setupSlidevApp();
    const payload = await makeZip({
      "dist/index.html":
        "<html><head><title><script>alert(1)</script>Plataforma Segura - Slidev</title></head><body></body></html>",
      "dist/assets/index.js": "export {};",
      "manifest.json": "{ invalid json",
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/slidev?filename=slide2.zip",
      headers: { ...adminAuth, "content-type": "application/zip" },
      payload,
    });
    expect(res.statusCode, JSON.stringify(res.json())).toBe(201);
    expect(res.json().deck.title).not.toContain("<script>");
    expect(res.json().deck.title).toContain("Plataforma Segura");
  });

  it("preserves legacy deck compatibility and N+1 normalization", () => {
    const legacyDeck = normalizePresentationDeck({
      id: "legacy-slidev-1",
      title: "Legacy Slidev Deck",
      author: "Host",
      source: "slidev",
      conversionStatus: "completed",
      offlineReady: true,
      targetDurationMinutes: 30,
      links: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      slides: [
        {
          id: "slide-1",
          order: 0,
          title: "Slide 1",
          content: "",
          visualType: "embed",
          sourceType: "slidev",
          steps: [],
        },
        {
          id: "slide-2",
          order: 1,
          title: "Slide 2",
          content: "",
          visualType: "embed",
          sourceType: "slidev",
          steps: [],
        },
      ],
    });
    expect(legacyDeck.slides.length).toBe(3);
    expect(legacyDeck.slides[0]?.id).toBe("slide-0-qr");
    expect(legacyDeck.slides[0]?.visualType).toBe("markdown");
  });
});
