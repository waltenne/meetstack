import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  S3StorageAdapter,
  createDatabase,
  PostgresPresentationRepository,
  InMemoryPresentationRepository,
} from "@meetstack/core/server";
import {
  DocumentConversionError,
  LivePresentationService,
  type DocumentConverter,
} from "@meetstack/module-live-presentations/server";
import { buildServer } from "../src/server.js";

// Exercise the real URL, address and redirect checks without public DNS or HTTP.
vi.mock(import("../src/security/ssrf-guard.js"), async (importOriginal) => {
  const guard = await importOriginal();
  const dnsResolver = async (host: string) => {
    if (!["docs.google.com", "www.canva.com", "evil.com"].includes(host))
      throw new Error("Unexpected DNS request");
    return [{ address: "93.184.216.34", family: 4 }];
  };
  return {
    ...guard,
    assertSafePublicUrl: (url, options) =>
      guard.assertSafePublicUrl(url, { ...options, dnsResolver }),
    safeFetchWithRedirectValidation: (url, init, options) =>
      guard.safeFetchWithRedirectValidation(url, init, {
        ...options,
        dnsResolver,
        fetchImpl: async () => new Response(null, { status: 200 }),
      }),
  };
});

const apps: ReturnType<typeof buildServer>[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

async function bootstrapAdmin(app: ReturnType<typeof buildServer>) {
  const bootstrapResponse = await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: {
      name: "Admin Test",
      email: "admin@test.local",
      password: "admin-password-123",
    },
  });
  expect(bootstrapResponse.statusCode).toBe(201);
  const loginResponse = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "admin@test.local", password: "admin-password-123" },
    headers: { authorization: `Bearer ${bootstrapResponse.json().csrfToken}` },
  });
  expect(loginResponse.statusCode).toBe(200);
  const login = loginResponse.json();
  const cookie = loginResponse.headers["set-cookie"];
  return {
    cookie: (Array.isArray(cookie) ? cookie[0] : cookie) ?? "",
    "x-csrf-token": login.csrfToken,
  };
}

async function enableExternalSources(
  app: ReturnType<typeof buildServer>,
  adminAuth: Record<string, string>,
  sources = ["google_slides", "canva"],
) {
  const currentResponse = await app.inject({
    method: "GET",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
  });
  expect(currentResponse.statusCode).toBe(200);
  const current = currentResponse.json();
  const settings = structuredClone(current.global.settings);
  for (const source of sources) settings.sources[source].enabled = true;
  const updateResponse = await app.inject({
    method: "PUT",
    url: "/api/admin/modules/presentations/settings",
    headers: adminAuth,
    payload: {
      settings,
      reason: "Enable external sources for import transport tests",
      expectedVersion: current.global.version,
    },
  });
  expect(updateResponse.statusCode).toBe(200);
}

function setup(failure = false, presentationService?: LivePresentationService) {
  const storage = new S3StorageAdapter({
    bucket: "test-import",
    region: "us-east-1",
  });
  const upload = vi
    .spyOn(storage, "upload")
    .mockImplementation(async (key, body) => {
      if (body instanceof Readable) for await (const chunk of body) void chunk;
      return { key, etag: undefined };
    });
  const remove = vi.spyOn(storage, "delete").mockResolvedValue();
  vi.spyOn(storage, "download").mockImplementation(async () => ({
    body: Readable.from(Buffer.from("PNG")),
    contentType: "image/png",
    contentLength: 3,
    contentRange: undefined,
    etag: undefined,
    metadata: undefined,
  }));
  const converter: DocumentConverter = {
    async convert(directory, _source, onPage) {
      const path = join(directory, "page.png");
      await writeFile(path, "PNG");
      await onPage(path, 1);
      if (failure) throw new DocumentConversionError(422, "Invalid document");
      return 1;
    },
  };
  const app = buildServer({
    storage,
    documentConverter: converter,
    presentationService,
  });
  apps.push(app);
  return { app, upload, remove };
}

const request = {
  method: "POST" as const,
  url: "/api/presentations/import?title=Imported",
  headers: { "content-type": "application/pdf" },
  payload: Buffer.from("%PDF-1.4\nfixture"),
};

describe("presentation import transport", () => {
  it("persists a protected deck with public slide proxy and no credentials", async () => {
    const { app, upload } = setup();
    const adminAuth = await bootstrapAdmin(app);
    const response = await app.inject({
      ...request,
      headers: { ...request.headers, ...adminAuth },
    });
    expect(response.statusCode).toBe(201);
    const { id, deck, hostToken } = response.json();
    expect(hostToken).toMatch(/^[a-f0-9]{64}$/);
    expect(deck.source).toBe("pdf");
    expect(deck.conversionStatus).toBe("completed");
    expect(upload).toHaveBeenCalledOnce();
    // Without credentials should return 401
    expect(
      (await app.inject(`/api/presentations/decks/${id}`)).statusCode,
    ).toBe(401);
    // With hostToken + session cookie should succeed and return the deck
    const authorized = await app.inject({
      url: `/api/presentations/decks/${id}`,
      headers: { ...adminAuth, authorization: `Bearer ${hostToken}` },
    });
    expect(authorized.statusCode).toBe(200);
    const authorizedDeck = authorized.json();
    expect(authorizedDeck.slides).toHaveLength(deck.slides.length);
    expect(authorizedDeck.slides[0].id).toBe("slide-0-qr");
    expect(authorizedDeck.slides[1].order).toBe(1);
    // Public slide proxy should work without auth
    const image = await app.inject(deck.slides[1].imageUrl);
    expect(image.statusCode).toBe(200);
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.body).not.toContain(hostToken);
    expect(
      (
        await app.inject(
          `/api/presentations/decks/${id}/slides/${randomUUID()}/image`,
        )
      ).statusCode,
    ).toBe(404);
  });

  it("compensates uploaded artifacts when conversion fails", async () => {
    const { app, upload, remove } = setup(true);
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(422);
    expect(remove).toHaveBeenCalledWith(upload.mock.calls[0]![0]);
  });

  it("compensates artifacts when durable deck creation fails", async () => {
    const repository = new InMemoryPresentationRepository();
    vi.spyOn(repository, "createDeck").mockRejectedValue(
      new Error("Database unavailable"),
    );
    const { app, upload, remove } = setup(
      false,
      new LivePresentationService(repository),
    );
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(503);
    expect(remove).toHaveBeenCalledWith(upload.mock.calls[0]![0]);
  });

  it("rejects oversized and mismatched documents before conversion", async () => {
    const { app, upload } = setup();
    const adminAuth = await bootstrapAdmin(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
          payload: Buffer.from("not pdf"),
        })
      ).statusCode,
    ).toBe(415);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
          payload: Buffer.alloc(15 * 1024 * 1024 + 1),
        })
      ).statusCode,
    ).toBe(413);
    expect(upload).not.toHaveBeenCalled();
  });

  it("imports Google Slides presentations and creates embed deck with Slide 0 QR code", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    await enableExternalSources(app, adminAuth);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        title: "Minha Apresentação Google",
        url: "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/edit?usp=sharing",
        mode: "embed",
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.deck.source).toBe("google_slides");
    expect(data.deck.capabilities.offline).toBe(false);
    expect(data.deck.capabilities.laser).toBe(true);
    expect(data.deck.slides).toHaveLength(2);
    expect(data.deck.slides[0].id).toBe("slide-0-qr");
    expect(data.deck.slides[1].visualType).toBe("embed");
    expect(data.deck.slides[1].externalEmbedUrl).toContain(
      "https://docs.google.com/presentation/d/1XJyeFOEY-GVgJmKQT9JZ8IvbxGmLkh1K6IKh_1RZoGk/embed",
    );
  });

  it("imports Canva presentations and creates embed deck", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    await enableExternalSources(app, adminAuth);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        title: "Design Canva",
        url: "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/edit?utm_content=DAHYfLAZ1mg",
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.deck.source).toBe("canva");
    expect(data.deck.slides[1].externalEmbedUrl).toBe(
      "https://www.canva.com/design/DAHYfLAZ1mg/2XKwJCjD4LxyD8_VZ_fuFA/view?embed",
    );
  });

  it("blocks SSRF attempts on external presentation import", async () => {
    const { app } = setup();
    const adminAuth = await bootstrapAdmin(app);
    const res = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        url: "https://127.0.0.1/evil",
      },
    });
    expect(res.statusCode).toBe(403);

    const res2 = await app.inject({
      method: "POST",
      url: "/api/presentations/import/external",
      headers: { "content-type": "application/json", ...adminAuth },
      payload: {
        url: "https://evil.com/fake",
      },
    });
    expect(res2.statusCode).toBe(400);
  });

  it("fails closed without configured object storage", async () => {
    const app = buildServer();
    const adminAuth = await bootstrapAdmin(app);
    apps.push(app);
    expect(
      (
        await app.inject({
          ...request,
          headers: { ...request.headers, ...adminAuth },
        })
      ).statusCode,
    ).toBe(503);
  });
});

it.skipIf(
  !process.env.MEETSTACK_TEST_DATABASE_URL ||
    !process.env.MEETSTACK_TEST_S3_ENDPOINT,
)(
  "persists imported artifacts across API instances using PostgreSQL and S3",
  async () => {
    const database = createDatabase({
      connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
    });
    const bucket = `presentation-${randomUUID()}`;
    const makeStorage = () =>
      new S3StorageAdapter({
        bucket,
        region: "us-east-1",
        endpoint: process.env.MEETSTACK_TEST_S3_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.MEETSTACK_TEST_S3_ACCESS_KEY_ID!,
          secretAccessKey: process.env.MEETSTACK_TEST_S3_SECRET_ACCESS_KEY!,
        },
      });
    const storage = makeStorage();
    await storage.ensureBucket({ createIfMissing: true });
    const first = buildServer({
      storage,
      presentationService: new LivePresentationService(
        new PostgresPresentationRepository(database.db),
      ),
      documentConverter: {
        async convert(directory, _source, onPage) {
          const path = join(directory, "page.png");
          await writeFile(path, "PNG durable artifact");
          await onPage(path, 1);
          return 1;
        },
      },
    });
    const second = buildServer({
      storage: makeStorage(),
      presentationService: new LivePresentationService(
        new PostgresPresentationRepository(database.db),
      ),
    });
    let key: string | undefined;
    try {
      const address = await first.listen({ host: "127.0.0.1", port: 0 });
      const adminAuth = await bootstrapAdmin(first);
      const response = await fetch(`${address}${request.url}`, {
        method: "POST",
        headers: { ...request.headers, ...adminAuth },
        body: request.payload,
      });
      expect(response.status).toBe(201);
      const { id, deck, hostToken } = (await response.json()) as {
        id: string;
        deck: { slides: { id: string; imageUrl?: string }[] };
        hostToken: string;
      };
      // slides[0] is the injected QR slide; the imported page carries the image.
      const slide = deck.slides.find((candidate) => candidate.imageUrl)!;
      key = `presentations/${id}/${slide.id}.png`;
      expect(
        (
          await second.inject({
            url: `/api/presentations/decks/${id}`,
            headers: {
              ...(await bootstrapAdmin(second)),
              authorization: `Bearer ${hostToken}`,
            },
          })
        ).statusCode,
      ).toBe(200);
      const image = await second.inject(slide.imageUrl!);
      expect(image.statusCode).toBe(200);
      expect(image.body).toBe("PNG durable artifact");
    } finally {
      if (key) await storage.delete(key);
      await first.close();
      await second.close();
      await database.close();
    }
  },
  60_000,
);

/** Minimal stored (uncompressed) ZIP; the extractor does not check CRCs. */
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

describe("slidev runtime isolation", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg"><script>fetch("/api/auth/me")</script></svg>';

  async function setupSlidev() {
    const storage = new S3StorageAdapter({
      bucket: "test-slidev",
      region: "us-east-1",
    });
    const objects = new Map<string, Buffer>();
    const upload = vi
      .spyOn(storage, "upload")
      .mockImplementation(async (key, body) => {
        objects.set(key, Buffer.from(body as Buffer));
        return { key, etag: undefined };
      });
    vi.spyOn(storage, "download").mockImplementation(async (key) => {
      const body = objects.get(key);
      if (!body) throw new Error("NoSuchKey");
      return {
        body,
        contentType: undefined,
        contentLength: body.length,
        contentRange: undefined,
        etag: undefined,
        metadata: undefined,
      };
    });
    // Real storage deletes succeed; without this mock the rollback cleanup
    // fails silently against the fake bucket and hides success-path wipes.
    vi.spyOn(storage, "delete").mockImplementation(async (key) => {
      objects.delete(key);
      return;
    });
    const app = buildServer({ storage });
    apps.push(app);
    const adminAuth = await bootstrapAdmin(app);
    await enableExternalSources(app, adminAuth, ["slidev"]);
    const importZip = (files: Record<string, string>) =>
      app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev?title=Deck",
        headers: { ...adminAuth, "content-type": "application/zip" },
        payload: storedZip(files),
      });
    return { app, adminAuth, upload, importZip };
  }

  const runtimeUrlOf = (deck: {
    slides: Array<{ externalEmbedUrl?: string }>;
  }) => deck.slides.find((slide) => slide.externalEmbedUrl)?.externalEmbedUrl;

  const bundle = {
    "dist/index.html": "<html><head></head><body>deck</body></html>",
    "dist/assets/logo.svg": svg,
    "dist/assets/index.js": "export {};",
  };

  it("rejects bundles with file types outside the runtime allowlist", async () => {
    const { importZip, upload } = await setupSlidev();
    const response = await importZip({
      ...bundle,
      "dist/payload.xhtml": "<html/>",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("SLIDEV_FILE_TYPE_NOT_ALLOWED");
    expect(response.json().message).toContain("dist/payload.xhtml");
    expect(upload).not.toHaveBeenCalled();
  });

  it("ignores Slidev static hosting redirect metadata without serving it", async () => {
    const { app, importZip, upload } = await setupSlidev();
    const response = await importZip({
      ...bundle,
      "dist/_redirects": "/* /index.html 200",
    });
    expect(response.statusCode).toBe(201);
    expect(upload.mock.calls.some(([key]) => key.endsWith("/_redirects"))).toBe(
      false,
    );
    const runtimeUrl = runtimeUrlOf(response.json().deck)!;
    expect((await app.inject(`${runtimeUrl}_redirects`)).statusCode).toBe(404);
  });

  it("sandboxes every runtime asset and only lets HTML run scripts", async () => {
    const { app, importZip } = await setupSlidev();
    const response = await importZip(bundle);
    expect(response.statusCode).toBe(201);
    const runtimeUrl = runtimeUrlOf(response.json().deck)!;

    const html = await app.inject(runtimeUrl);
    expect(html.statusCode).toBe(200);
    expect(html.headers["content-security-policy"]).toMatch(
      /^sandbox allow-scripts;/,
    );
    expect(html.body).toContain(`<base href="${runtimeUrl}"><script>`);
    expect(html.body).toContain(
      'for (const name of ["localStorage", "sessionStorage"])',
    );

    const image = await app.inject(`${runtimeUrl}assets/logo.svg`);
    expect(image.statusCode).toBe(200);
    expect(image.headers["content-type"]).toBe("image/svg+xml");
    expect(image.headers["content-security-policy"]).toMatch(/^sandbox;/);
    expect(image.body).toBe(svg);
  });

  it("lets the opaque-origin runtime load its module scripts", async () => {
    const { app, importZip } = await setupSlidev();
    const runtimeUrl = runtimeUrlOf((await importZip(bundle)).json().deck)!;
    const script = await app.inject({
      url: `${runtimeUrl}assets/index.js`,
      headers: { origin: "null" },
    });
    expect(script.statusCode).toBe(200);
    expect(script.headers["access-control-allow-origin"]).toBe("*");
  });

  it("requires the deck capability to read the runtime", async () => {
    const { app, adminAuth, importZip } = await setupSlidev();
    const response = await importZip(bundle);
    const { id, deck } = response.json();
    const runtimeUrl = runtimeUrlOf(deck)!;
    const prefix = `/api/presentations/decks/${id}/runtime/`;
    expect(runtimeUrl).toMatch(new RegExp(`^${prefix}[A-Za-z0-9_-]{43}/$`));
    expect((await app.inject(runtimeUrl)).statusCode).toBe(200);
    const asset = await app.inject(`${runtimeUrl}assets/logo.svg`);
    expect(asset.statusCode).toBe(200);
    expect(asset.headers["cache-control"]).toMatch(/^private/);

    for (const url of [
      `${prefix}index.html`,
      `${prefix}assets/logo.svg`,
      `${prefix}${"A".repeat(43)}/index.html`,
    ]) {
      expect([403, 404]).toContain((await app.inject(url)).statusCode);
    }
    const other = await importZip(bundle);
    const otherCapability = runtimeUrlOf(other.json().deck)!.slice(
      prefix.length,
    );
    expect((await app.inject(`${prefix}${otherCapability}`)).statusCode).toBe(
      403,
    );

    // The studio copies decks into new decks before starting a session.
    const copy = await app.inject({
      method: "POST",
      url: "/api/presentations/decks",
      headers: adminAuth,
      payload: { ...deck, id: undefined },
    });
    expect(copy.statusCode).toBe(201);
    expect(runtimeUrlOf(copy.json().deck)).toBe(runtimeUrl);
  });

  it("keeps the runtime URL away from the audience", async () => {
    const { app, adminAuth, importZip } = await setupSlidev();
    const imported = (await importZip(bundle)).json();
    const session = (
      await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        payload: { deckId: imported.id },
        headers: {
          ...adminAuth,
          authorization: `Bearer ${imported.hostToken}`,
        },
      })
    ).json();
    const base = `/api/presentations/${session.code}`;
    const publicState = (await app.inject(`${base}/public`)).json();
    const publicDeck = (await app.inject(`${base}/deck`)).json();
    expect(publicState.currentSlide.id).toBe("slide-0-qr");
    expect(publicDeck.slides[0].id).toBe("slide-0-qr");
    const audienceView = JSON.stringify([publicState, publicDeck]);
    expect(audienceView).not.toContain("/runtime/");

    const stage = await app.inject({
      url: `${base}/stage-deck`,
      headers: { authorization: `Bearer ${session.hostToken}` },
    });
    expect(stage.statusCode).toBe(200);
    expect(runtimeUrlOf(stage.json())).toBe(runtimeUrlOf(imported.deck));
  });

  describe("slidev ZIP bundle validation", () => {
    const traversalBundle = {
      ...bundle,
      "../../etc/passwd": "root:x:0:0:root:/root:/bin/bash",
    };

    const forbiddenBundle = {
      ...bundle,
      ".git/config": "[core]",
    };

    const deepBundle: Record<string, string> = { ...bundle };
    (() => {
      let path = "dist";
      for (let i = 0; i < 18; i += 1) {
        path = `${path}/a`;
        deepBundle[`${path}/file.txt`] = "x";
      }
    })();

    const duplicateBundle: Record<string, string> = {
      ...bundle,
      "dist/./index.html": "<html/>",
    };

    async function makeSymlinkZip(): Promise<Buffer> {
      // storedZip writes local/central headers only; mark the link entry as a
      // UNIX symlink via the extra field would require a full writer, so we
      // instead craft a central directory claiming symlink mode directly.
      const files: Array<{ name: string; content: string; symlink: boolean }> =
        [
          { name: "dist/link", content: "<html/>", symlink: true },
          { name: "dist/index.html", content: "<html/>", symlink: false },
        ];
      const locals: Buffer[] = [];
      const centrals: Buffer[] = [];
      let offset = 0;
      for (const file of files) {
        const nameBuf = Buffer.from(file.name);
        const data = Buffer.from(file.content);
        const local = Buffer.alloc(30 + nameBuf.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        local.writeUInt16LE(0, 28); // no extra
        nameBuf.copy(local, 30);
        const central = Buffer.alloc(46 + nameBuf.length);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(3 << 8, 4); // UNIX host (version made by)
        central.writeUInt16LE(20, 6);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt16LE(0, 30); // no extra
        central.writeUInt16LE(0, 32); // no comment
        central.writeUInt32LE((0xa000 << 16) >>> 0, 38); // UNIX symlink external attr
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

    it("rejects path traversal entries without extracting or uploading", async () => {
      const { importZip, upload } = await setupSlidev();
      const response = await importZip(traversalBundle);
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe("PATH_TRAVERSAL");
      expect(upload).not.toHaveBeenCalled();
    });

    it("rejects symlink entries without extracting or uploading", async () => {
      const { app, adminAuth, upload } = await setupSlidev();
      const response = await app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev?title=Deck",
        headers: { ...adminAuth, "content-type": "application/zip" },
        payload: await makeSymlinkZip(),
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe("SYMLINK_NOT_ALLOWED");
      expect(upload).not.toHaveBeenCalled();
    });

    it("rejects forbidden segments (.git) without extracting or uploading", async () => {
      const { importZip, upload } = await setupSlidev();
      const response = await importZip(forbiddenBundle);
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe("FORBIDDEN_FILE");
      expect(upload).not.toHaveBeenCalled();
    });

    it("rejects directory depth beyond the limit without uploading", async () => {
      const { importZip, upload } = await setupSlidev();
      const response = await importZip(deepBundle);
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe("LIMIT_EXCEEDED");
      expect(upload).not.toHaveBeenCalled();
    });

    it("rejects normalized duplicate entries without uploading", async () => {
      const { importZip, upload } = await setupSlidev();
      const response = await importZip(duplicateBundle);
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe("DUPLICATE_ENTRY");
      expect(upload).not.toHaveBeenCalled();
    });

    it("rejects a truncated/corrupt ZIP with no uploads", async () => {
      const { app, adminAuth, upload } = await setupSlidev();
      const corrupt = storedZip({
        "dist/index.html": "<html/>",
      }).subarray(0, 40);
      const response = await app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev?title=Deck",
        headers: { ...adminAuth, "content-type": "application/zip" },
        payload: corrupt,
      });
      expect(response.statusCode).toBe(400);
      expect(upload).not.toHaveBeenCalled();
    });

    it("cleans up partial uploads when storage fails mid-batch", async () => {
      const storage = new S3StorageAdapter({
        bucket: "test-slidev-cleanup",
        region: "us-east-1",
      });
      const objects = new Map<string, Buffer>();
      let uploadCount = 0;
      const upload = vi
        .spyOn(storage, "upload")
        .mockImplementation(async (key, body) => {
          uploadCount += 1;
          if (uploadCount === 2) throw new Error("storage failure mid-batch");
          objects.set(key, Buffer.from(body as Buffer));
          return { key, etag: undefined };
        });
      vi.spyOn(storage, "download").mockImplementation(async (key) => {
        const body = objects.get(key);
        if (!body) throw new Error("NoSuchKey");
        return {
          body,
          contentType: undefined,
          contentLength: body.length,
          contentRange: undefined,
          etag: undefined,
          metadata: undefined,
        };
      });
      vi.spyOn(storage, "delete").mockImplementation(async (key) => {
        objects.delete(key);
        return;
      });
      const app = buildServer({ storage });
      apps.push(app);
      const adminAuth = await bootstrapAdmin(app);
      await enableExternalSources(app, adminAuth, ["slidev"]);
      const bundleMany: Record<string, string> = {
        "dist/index.html": "<html/>",
        "dist/assets/a.js": "export {};",
        "dist/assets/b.js": "export {};",
      };
      const response = await app.inject({
        method: "POST",
        url: "/api/presentations/import/slidev?title=Deck",
        headers: { ...adminAuth, "content-type": "application/zip" },
        payload: storedZip(bundleMany),
      });
      expect(response.statusCode).toBe(503);
      // Only the first upload persisted; the second never landed and the
      // failed batch cleaned up the one that did.
      expect(upload).toHaveBeenCalledTimes(2);
      expect(objects.size).toBe(0);
      await app.close();
    });
  });
});
