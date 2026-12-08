import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { STORAGE_MAX_BYTES } from "@meetstack/contracts";
import {
  InMemoryStorageFileRepository,
  type S3StorageAdapter,
  type StorageFile,
} from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
const jpeg = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70]);
const gif = Buffer.from("GIF89a-image-data", "ascii");
const webp = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from("WEBP", "ascii"),
]);
const pdf = Buffer.from("%PDF-1.7\n", "ascii");

const apps: ReturnType<typeof buildServer>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function setup() {
  const objects = new Map<string, Buffer>();
  const storage = {
    upload: vi.fn(async (key: string, body: Readable) => {
      const chunks: Buffer[] = [];
      for await (const chunk of body) chunks.push(Buffer.from(chunk));
      objects.set(key, Buffer.concat(chunks));
      return { key };
    }),
    download: vi.fn(async (key: string, options: { range?: string }) => {
      const content = objects.get(key)!;
      return options.range
        ? {
            body: Readable.from(content.subarray(0, 4)),
            contentLength: 4,
            contentRange: `bytes 0-3/${content.length}`,
          }
        : { body: Readable.from(content), contentLength: content.length };
    }),
    delete: vi.fn(async (key: string) => {
      objects.delete(key);
    }),
    exists: vi.fn(async (key: string) => objects.has(key)),
    getSignedDownloadUrl: vi.fn(async () => undefined),
    ensureBucket: vi.fn(async () => {}),
    close: vi.fn(),
  };
  const repository = new InMemoryStorageFileRepository();
  const app = buildServer({
    storage: storage as unknown as S3StorageAdapter,
    storageRepository: repository,
  });
  apps.push(app);
  const session = (
    await app.inject({
      method: "POST",
      url: "/api/raffle/sessions",
      payload: { title: "Storage gap test" },
    })
  ).json();
  const auth = { authorization: `Bearer ${session.hostToken}` };
  const upload = (
    payload: Buffer | Readable = png,
    headers: Record<string, string> = auth,
    contentType = "image/png",
    filename = "image.png",
  ) =>
    app.inject({
      method: "POST",
      url: `/api/storage/upload?tool=live-raffle&sessionCode=${session.code}&filename=${filename}`,
      headers: {
        ...headers,
        ...(contentType ? { "content-type": contentType } : {}),
      },
      payload,
    });
  return { app, storage, repository, session, auth, upload };
}

function seededFile(id: string, sessionCode: string): StorageFile {
  return {
    id,
    tool: "live-raffle",
    sessionCode,
    ownerTokenHash: "a".repeat(64),
    key: `sessions/${sessionCode}/${id}`,
    filename: "seeded.png",
    contentType: "image/png",
    sizeBytes: png.length,
    sha256: "b".repeat(64),
    status: "uploaded",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("storage upload size boundary", () => {
  it("accepts exactly 15 MiB and rejects a byte over", async () => {
    const { upload } = await setup();
    const exact = Buffer.concat([
      png,
      Buffer.alloc(STORAGE_MAX_BYTES - png.length),
    ]);
    const accepted = await upload(exact);
    expect(accepted.statusCode).toBe(201);
    expect(accepted.json().sizeBytes).toBe(STORAGE_MAX_BYTES);

    const over = Buffer.concat([
      png,
      Buffer.alloc(STORAGE_MAX_BYTES - png.length + 1),
    ]);
    expect((await upload(over)).statusCode).toBe(413);

    const streamed = await upload(
      Readable.from([Buffer.concat([png, Buffer.alloc(STORAGE_MAX_BYTES)])]),
    );
    expect(streamed.statusCode).toBe(413);
  });
});

describe("storage content type enforcement", () => {
  it("accepts JPEG, GIF, WebP and PDF signatures", async () => {
    const { upload } = await setup();
    const cases: Array<[Buffer, string, string]> = [
      [jpeg, "image/jpeg", "photo.jpg"],
      [gif, "image/gif", "animation.gif"],
      [webp, "image/webp", "picture.webp"],
      [pdf, "application/pdf", "document.pdf"],
    ];
    for (const [body, contentType, filename] of cases) {
      const response = await upload(body, undefined, contentType, filename);
      expect(response.statusCode, contentType).toBe(201);
      expect(response.json().contentType).toBe(contentType);
    }
  });

  it("rejects a declared type whose signature does not match", async () => {
    const { upload } = await setup();
    expect((await upload(jpeg, undefined, "image/png")).statusCode).toBe(415);
    expect((await upload(png, undefined, "image/jpeg")).statusCode).toBe(415);
    expect((await upload(pdf, undefined, "image/png")).statusCode).toBe(415);
  });

  it("rejects unsupported, octet-stream and missing content types", async () => {
    const { upload } = await setup();
    expect(
      (await upload(png, undefined, "application/octet-stream")).statusCode,
    ).toBe(415);
    expect((await upload(png, undefined, "text/plain")).statusCode).toBe(415);
    expect((await upload(png, undefined, "")).statusCode).toBe(415);
  });

  it("sets inline and attachment dispositions by type", async () => {
    const { app, upload } = await setup();
    const image = (await upload()).json();
    const imageResponse = await app.inject({ url: image.url });
    expect(imageResponse.statusCode).toBe(200);
    expect(imageResponse.headers["content-disposition"]).toContain("inline");
    expect(imageResponse.headers["content-type"]).toBe("image/png");

    const document = (
      await upload(pdf, undefined, "application/pdf", "document.pdf")
    ).json();
    const documentResponse = await app.inject({ url: document.url });
    expect(documentResponse.statusCode).toBe(200);
    expect(documentResponse.headers["content-disposition"]).toContain(
      "attachment",
    );
  });

  it("sets cache, security and validator headers on download", async () => {
    const { app, upload } = await setup();
    const file = (await upload()).json();
    const response = await app.inject({ url: file.url });
    expect(response.headers["cache-control"]).toBe(
      "public, max-age=0, must-revalidate",
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-security-policy"]).toBe(
      "sandbox; default-src 'none'",
    );
    expect(response.headers["accept-ranges"]).toBe("bytes");
    expect(response.headers.etag).toBe(`"${file.sha256}"`);
  });
});

describe("storage deletion visibility", () => {
  it("returns 404 for metadata, download and presigned after deletion", async () => {
    const { app, upload, auth } = await setup();
    const file = (await upload()).json();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: file.url,
          headers: auth,
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (await app.inject({ url: `${file.url}?metadata=true` })).statusCode,
    ).toBe(404);
    expect((await app.inject({ url: file.url })).statusCode).toBe(404);
    expect(
      (await app.inject({ url: `${file.url}/presigned` })).statusCode,
    ).toBe(404);
  });

  it("excludes deleted files from the session listing", async () => {
    const { app, upload, session, auth } = await setup();
    const kept = (await upload()).json();
    const removed = (
      await upload(png, undefined, "image/png", "second.png")
    ).json();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: removed.url,
          headers: auth,
        })
      ).statusCode,
    ).toBe(204);
    const list = await app.inject({
      url: `/api/storage/sessions/${session.code}?tool=live-raffle`,
      headers: auth,
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().files.map((file: { id: string }) => file.id)).toEqual([
      kept.id,
    ]);
  });
});

describe("storage session pagination", () => {
  it("returns nextCursor at the page limit and the remainder afterwards", async () => {
    const { app, repository, session, auth } = await setup();
    const ids = Array.from(
      { length: 101 },
      (_, index) =>
        `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    );
    for (const id of ids) await repository.create(seededFile(id, session.code));

    const firstPage = await app.inject({
      url: `/api/storage/sessions/${session.code}?tool=live-raffle`,
      headers: auth,
    });
    expect(firstPage.statusCode).toBe(200);
    expect(firstPage.json().files).toHaveLength(100);
    expect(firstPage.json().nextCursor).toBe(ids[99]);

    const secondPage = await app.inject({
      url: `/api/storage/sessions/${session.code}?tool=live-raffle&after=${ids[99]}`,
      headers: auth,
    });
    expect(secondPage.statusCode).toBe(200);
    expect(
      secondPage.json().files.map((file: { id: string }) => file.id),
    ).toEqual([ids[100]]);
    expect(secondPage.json().nextCursor).toBeNull();
  });
});

describe("storage input validation", () => {
  it("rejects unknown, missing and invalid upload parameters", async () => {
    const { app, session, auth } = await setup();
    const base = `/api/storage/upload?sessionCode=${session.code}&filename=image.png`;
    expect(
      (
        await app.inject({
          method: "POST",
          url: `${base}&tool=live-raffle&extra=1`,
          headers: { ...auth, "content-type": "image/png" },
          payload: png,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: "POST",
          url: base,
          headers: { ...auth, "content-type": "image/png" },
          payload: png,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `${base}&tool=unknown`,
          headers: { ...auth, "content-type": "image/png" },
          payload: png,
        })
      ).statusCode,
    ).toBe(400);
  });

  it("rejects traversal, control characters and overlong filenames", async () => {
    const { app, session, auth } = await setup();
    const filenames = [
      "..%2Fetc%2Fpasswd",
      "evil%0Aname.png",
      "a".repeat(201),
      "back%5Cslash.png",
    ];
    for (const filename of filenames) {
      const response = await app.inject({
        method: "POST",
        url: `/api/storage/upload?tool=live-raffle&sessionCode=${session.code}&filename=${filename}`,
        headers: { ...auth, "content-type": "image/png" },
        payload: png,
      });
      expect(response.statusCode, filename).toBe(400);
    }
  });

  it("rejects malformed file identifiers and unknown download parameters", async () => {
    const { app, upload } = await setup();
    expect(
      (
        await app.inject({
          url: "/api/storage/files/not-a-uuid?metadata=true",
        })
      ).statusCode,
    ).toBe(400);
    const file = (await upload()).json();
    expect(
      (await app.inject({ url: `${file.url}?metadata=true&extra=1` }))
        .statusCode,
    ).toBe(400);
    expect(
      (await app.inject({ url: `${file.url}?metadata=maybe` })).statusCode,
    ).toBe(400);
  });

  it("rejects unexpected reconcile fields", async () => {
    const { app, session, auth } = await setup();
    const response = await app.inject({
      method: "POST",
      url: "/api/storage/reconcile",
      headers: auth,
      payload: {
        tool: "live-raffle",
        sessionCode: session.code,
        extra: true,
      },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe("storage ownership and range handling", () => {
  it("forbids another host from signing or deleting a file", async () => {
    const { app, upload } = await setup();
    const file = (await upload()).json();
    const stranger = (
      await app.inject({
        method: "POST",
        url: "/api/raffle/sessions",
        payload: { title: "Other host" },
      })
    ).json();
    const foreign = { authorization: `Bearer ${stranger.hostToken}` };
    expect(
      (await app.inject({ url: `${file.url}/presigned`, headers: foreign }))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: file.url,
          headers: foreign,
        })
      ).statusCode,
    ).toBe(403);
    expect((await app.inject({ url: file.url })).statusCode).toBe(200);
  });

  it("rejects malformed and reversed ranges and forwards suffix ranges", async () => {
    const { app, upload } = await setup();
    const file = (await upload()).json();
    for (const range of ["bytes=abc", "bytes=5-2", "bytes=", "bytes=12-"]) {
      const response = await app.inject({
        url: file.url,
        headers: { range },
      });
      expect(response.statusCode, range).toBe(416);
      expect(response.headers["content-range"]).toBe(`bytes */${png.length}`);
    }
    const suffix = await app.inject({
      url: file.url,
      headers: { range: "bytes=-5" },
    });
    expect(suffix.statusCode).toBe(206);
    expect(suffix.headers["content-range"]).toBe(`bytes 0-3/${png.length}`);
  });
});
