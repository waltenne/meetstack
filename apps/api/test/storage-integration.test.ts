import { randomBytes, createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createDatabase,
  PostgresSessionRepository,
  PostgresRaffleRepository,
  PostgresStorageFileRepository,
  S3StorageAdapter,
  RedisCache,
} from "@meetstack/core/server";
import { LiveRaffleService } from "@meetstack/module-live-raffle/server";
import { buildServer } from "../src/server.js";

describe.skipIf(
  !process.env.MEETSTACK_TEST_DATABASE_URL ||
    !process.env.MEETSTACK_TEST_S3_ENDPOINT,
)("storage HTTP + PostgreSQL + S3", () => {
  it("persists across API instances, streams multipart-sized bodies, signs externally and reconciles", async () => {
    const database = createDatabase({
      connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
    });
    const bucket = `meetstack-api-${randomBytes(8).toString("hex")}`;
    const makeStorage = () =>
      new S3StorageAdapter({
        bucket,
        region: "us-east-1",
        endpoint: process.env.MEETSTACK_TEST_S3_ENDPOINT,
        publicEndpoint: process.env.MEETSTACK_TEST_S3_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.MEETSTACK_TEST_S3_ACCESS_KEY_ID!,
          secretAccessKey: process.env.MEETSTACK_TEST_S3_SECRET_ACCESS_KEY!,
        },
      });
    const storage = makeStorage();
    await storage.ensureBucket({ createIfMissing: true });
    const repository = new PostgresStorageFileRepository(database.db);
    const makeApp = (adapter: S3StorageAdapter) => {
      const cache = new RedisCache();
      return buildServer({
        sessionStore: new PostgresSessionRepository(database.db),
        raffleService: new LiveRaffleService(
          new PostgresRaffleRepository(database.db),
          cache,
        ),
        cache,
        storage: adapter,
        storageRepository: new PostgresStorageFileRepository(database.db),
      });
    };
    const app = makeApp(storage);
    const second = makeApp(makeStorage());
    try {
      const address = await app.listen({ host: "127.0.0.1", port: 0 });
      const session = (
        await app.inject({
          method: "POST",
          url: "/api/raffle/sessions",
          payload: {
            title: "Real storage",
            prizeImageUrl: "https://example.com/prize.png",
          },
        })
      ).json();
      const auth = { authorization: `Bearer ${session.hostToken}` };
      expect(
        (await second.inject(`/api/raffle/${session.code}/public`)).json()
          .prizeImageUrl,
      ).toBe("https://example.com/prize.png");
      const content = Buffer.concat([
        Buffer.from("%PDF-1.7\n"),
        Buffer.alloc(6 * 1024 * 1024, 32),
      ]);
      const response = await fetch(
        `${address}/api/storage/upload?tool=live-raffle&sessionCode=${session.code}&filename=document.pdf`,
        {
          method: "POST",
          headers: { ...auth, "content-type": "application/pdf" },
          body: content,
        },
      );
      expect(response.status).toBe(201);
      const file = (await response.json()) as {
        id: string;
        url: string;
        sha256: string;
      };
      expect(file.sha256).toBe(
        createHash("sha256").update(content).digest("hex"),
      );
      const partial = await second.inject({
        url: file.url,
        headers: { range: "bytes=0-7" },
      });
      expect(partial.statusCode).toBe(206);
      expect(partial.rawPayload).toEqual(content.subarray(0, 8));
      expect(partial.headers["content-disposition"]).toContain("attachment");
      const signed = (
        await second.inject({ url: `${file.url}/presigned`, headers: auth })
      ).json();
      expect(signed.expiresIn).toBe(3600);
      const direct = await fetch(signed.presignedUrl, {
        headers: { range: "bytes=0-7" },
      });
      expect(direct.status).toBe(206);
      expect(Buffer.from(await direct.arrayBuffer())).toEqual(
        content.subarray(0, 8),
      );
      const reconcile = await second.inject({
        method: "POST",
        url: "/api/storage/reconcile",
        headers: auth,
        payload: { tool: "live-raffle", sessionCode: session.code },
      });
      expect(reconcile.json()).toMatchObject({ checked: 1, missing: [] });
      const deletions = await Promise.all(
        [app, second].map((instance) =>
          instance.inject({ method: "DELETE", url: file.url, headers: auth }),
        ),
      );
      expect(deletions.every((result) => result.statusCode === 204)).toBe(true);
      expect((await repository.find(file.id))!.status).toBe("deleted");
      expect((await second.inject(file.url)).statusCode).toBe(404);
      expect((await app.inject("/health")).json().storage).toBe("healthy");
    } finally {
      await app.close();
      await second.close();
      await database.close();
    }
  }, 60000);
});
