import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { request as httpRequest } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryStorageFileRepository,
  type S3StorageAdapter,
} from "@meetstack/core/server";
import { buildServer } from "../src/server.js";

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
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
      payload: { title: "Storage test" },
    })
  ).json();
  const auth = { authorization: `Bearer ${session.hostToken}` };
  const upload = (payload = png, headers = auth, contentType = "image/png") =>
    app.inject({
      method: "POST",
      url: `/api/storage/upload?tool=live-raffle&sessionCode=${session.code}&filename=image.png`,
      headers: { ...headers, "content-type": contentType },
      payload,
    });
  return { app, storage, repository, session, auth, upload, objects };
}

describe("storage routes", () => {
  it("accepts presentation session hosts but rejects deck tokens and bounds chunked uploads", async () => {
    const { app, storage } = await setup();
    const deck = (
      await app.inject({
        method: "POST",
        url: "/api/presentations/decks",
        payload: {
          title: "Images",
          slides: [{ id: "first", title: "Image", order: 0 }],
        },
      })
    ).json();
    const session = (
      await app.inject({
        method: "POST",
        url: "/api/presentations/sessions",
        headers: { authorization: `Bearer ${deck.hostToken}` },
        payload: { deckId: deck.id },
      })
    ).json();
    const url = `/api/storage/upload?tool=live-presentations&sessionCode=${session.code}&filename=slide.png`;
    expect(
      (
        await app.inject({
          method: "POST",
          url,
          headers: {
            authorization: `Bearer ${deck.hostToken}`,
            "content-type": "image/png",
          },
          payload: png,
        })
      ).statusCode,
    ).toBe(403);
    const response = await app.inject({
      method: "POST",
      url,
      headers: {
        authorization: `Bearer ${session.hostToken}`,
        "content-type": "image/png",
      },
      payload: Readable.from([png]),
    });
    expect(response.statusCode).toBe(201);
    const file = response.json();
    expect(
      (await app.inject({ url: `${file.url}/presigned` })).statusCode,
    ).toBe(401);
    expect(
      (await app.inject({ method: "DELETE", url: file.url })).statusCode,
    ).toBe(401);
    const oversized = await app.inject({
      method: "POST",
      url,
      headers: {
        authorization: `Bearer ${session.hostToken}`,
        "content-type": "image/png",
      },
      payload: Readable.from([
        png,
        ...Array.from({ length: 16 }, () => Buffer.alloc(1024 * 1024)),
      ]),
    });
    expect(oversized.statusCode).toBe(413);
    const address = await app.listen({ host: "127.0.0.1", port: 0 });
    const networkStatus = await new Promise<number | undefined>(
      (resolve, reject) => {
        const request = httpRequest(
          `${address}${url}`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${session.hostToken}`,
              "content-type": "image/png",
            },
          },
          (response) => {
            response.resume();
            resolve(response.statusCode);
          },
        );
        request.on("error", reject);
        request.write(png);
        for (let chunk = 0; chunk < 16; chunk++)
          request.write(Buffer.alloc(1024 * 1024));
        request.end();
      },
    );
    expect(networkStatus).toBe(413);
    expect(storage.upload).toHaveBeenCalledTimes(1);
  });
  it("uploads with checksum, streams ranges, hides internal metadata and deletes idempotently", async () => {
    const { app, upload, auth, session } = await setup();
    const response = await upload();
    expect(response.statusCode).toBe(201);
    const file = response.json();
    expect(file.sha256).toBe(createHash("sha256").update(png).digest("hex"));
    expect(file).not.toHaveProperty("key");
    expect(file).not.toHaveProperty("ownerTokenHash");
    expect(file.url).toBe(`/api/storage/files/${file.id}`);
    expect((await app.inject(file.url)).rawPayload).toEqual(png);
    const range = await app.inject({
      url: file.url,
      headers: { range: "bytes=0-3" },
    });
    expect(range.statusCode).toBe(206);
    expect(range.headers["content-range"]).toBe(`bytes 0-3/${png.length}`);
    expect(
      (await app.inject({ url: file.url, headers: { range: "bytes=99-100" } }))
        .statusCode,
    ).toBe(416);
    expect((await app.inject(`${file.url}?metadata=true`)).json().id).toBe(
      file.id,
    );
    const list = await app.inject({
      url: `/api/storage/sessions/${session.code}?tool=live-raffle`,
      headers: auth,
    });
    expect(list.json().files).toHaveLength(1);
    const signed = await app.inject({
      url: `${file.url}/presigned`,
      headers: auth,
    });
    expect(signed.json()).toEqual({ url: file.url, expiresIn: null });
    expect(
      (await app.inject({ method: "DELETE", url: file.url, headers: auth }))
        .statusCode,
    ).toBe(204);
    expect((await app.inject(file.url)).statusCode).toBe(404);
    expect(
      (await app.inject({ method: "DELETE", url: file.url, headers: auth }))
        .statusCode,
    ).toBe(204);
  });

  it("rejects unauthenticated, foreign host, unsafe MIME, spoofed bytes and oversized uploads", async () => {
    const { app, upload, auth, session, storage } = await setup();
    expect((await upload(png, {} as typeof auth)).statusCode).toBe(401);
    const foreign = (
      await app.inject({
        method: "POST",
        url: "/api/raffle/sessions",
        payload: { title: "Another host" },
      })
    ).json();
    expect(
      (await upload(png, { authorization: `Bearer ${foreign.hostToken}` }))
        .statusCode,
    ).toBe(403);
    expect((await upload(png, auth, "image/svg+xml")).statusCode).toBe(415);
    expect((await upload(Buffer.from("<html>bad</html>"))).statusCode).toBe(
      415,
    );
    const tooLarge = await upload(Buffer.alloc(15 * 1024 * 1024 + 1));
    expect(tooLarge.statusCode).toBe(413);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(
      (
        await app.inject({
          url: `/api/storage/sessions/${session.code}?tool=live-raffle`,
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/storage/reconcile",
          payload: { tool: "live-raffle", sessionCode: session.code },
        })
      ).statusCode,
    ).toBe(401);
  });

  it("retains deletion tombstones on S3 failure and reconciles only the authorized session", async () => {
    const { app, upload, auth, session, storage, repository, objects } =
      await setup();
    const first = (await upload()).json();
    const second = (await upload()).json();
    objects.delete((await repository.find(second.id))!.key);
    storage.delete.mockRejectedValueOnce(
      new Error("private upstream endpoint"),
    );
    const deletion = await app.inject({
      method: "DELETE",
      url: first.url,
      headers: auth,
    });
    expect(deletion.statusCode).toBe(503);
    expect(deletion.body).not.toContain("upstream");
    expect((await app.inject(first.url)).statusCode).toBe(404);
    const result = await app.inject({
      method: "POST",
      url: "/api/storage/reconcile",
      headers: auth,
      payload: { tool: "live-raffle", sessionCode: session.code },
    });
    expect(result.json()).toMatchObject({
      checked: 2,
      deleted: 1,
      missing: [second.id],
    });
    expect((await repository.find(second.id))!.status).toBe("uploaded");
  });

  it("compensates metadata failure and refuses disabled storage", async () => {
    const { upload, repository, objects } = await setup();
    vi.spyOn(repository, "create").mockRejectedValueOnce(
      new Error("database failed"),
    );
    expect((await upload()).statusCode).toBe(503);
    expect(objects.size).toBe(0);
    const app = buildServer();
    apps.push(app);
    expect(
      (await app.inject({ method: "POST", url: "/api/storage/upload" }))
        .statusCode,
    ).toBe(503);
  });
});
