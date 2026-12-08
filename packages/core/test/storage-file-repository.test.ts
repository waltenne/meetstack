import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  SlideContentSchema,
  PresentationDeckCreateSchema,
  RaffleCreateSchema,
} from "@meetstack/contracts";
import { createDatabase } from "../src/db/client.js";
import { sessions, storageFiles } from "../src/db/schema.js";
import {
  InMemoryStorageFileRepository,
  PostgresStorageFileRepository,
  type StorageFileRepository,
  type StorageFile,
} from "../src/storage/storage-file-repository.js";

const database = process.env.MEETSTACK_TEST_DATABASE_URL
  ? createDatabase({
      connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
    })
  : undefined;
const codes: string[] = [];
it("preserves optional image references in slide creation and raffle contracts", () => {
  const slide = {
    id: "slide",
    title: "Image",
    order: 0,
    imageFileId: randomUUID(),
    imageUrl: `/api/storage/files/${randomUUID()}`,
  };
  expect(SlideContentSchema.parse(slide)).toMatchObject(slide);
  expect(
    PresentationDeckCreateSchema.parse({ title: "Images", slides: [slide] })
      .slides[0],
  ).toMatchObject(slide);
  expect(
    RaffleCreateSchema.parse({ title: "Prize", prizeImageUrl: slide.imageUrl })
      .prizeImageUrl,
  ).toBe(slide.imageUrl);
  expect(
    RaffleCreateSchema.safeParse({
      title: "Prize",
      prizeImageUrl: "javascript:alert(1)",
    }).success,
  ).toBe(false);
});
afterAll(async () => {
  if (!database) return;
  for (const code of codes) {
    await database.db
      .delete(storageFiles)
      .where(eq(storageFiles.sessionCode, code));
    await database.db.delete(sessions).where(eq(sessions.code, code));
  }
  await database.close();
});
function contract(
  name: string,
  factory: () => StorageFileRepository,
  postgres = false,
) {
  describe.skipIf(postgres && !database)(name, () => {
    it("persists concurrent files, isolates sessions, pages and keeps deletion tombstones", async () => {
      const repository = factory();
      const code = randomBytes(3).toString("hex").toUpperCase();
      if (postgres) {
        codes.push(code);
        await database!.db
          .insert(sessions)
          .values({ code, toolId: "live-raffle" });
      }
      const files: StorageFile[] = Array.from({ length: 5 }, () => ({
        id: randomUUID(),
        tool: "live-raffle",
        sessionCode: code,
        ownerTokenHash: randomBytes(32).toString("hex"),
        key: `test/${randomUUID()}`,
        filename: "image.png",
        contentType: "image/png",
        sizeBytes: 12,
        sha256: randomBytes(32).toString("hex"),
        status: "uploaded",
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
      await Promise.all(files.map((file) => repository.create(file)));
      expect(await repository.list("ZZZZZZ")).toEqual([]);
      const page = await repository.list(code, undefined, 2);
      const next = await repository.list(code, page.at(-1)!.id);
      expect(new Set([...page, ...next].map((file) => file.id)).size).toBe(5);
      await Promise.all([
        repository.markDeleted(page[0]!.id),
        repository.markDeleted(page[0]!.id),
      ]);
      expect((await repository.find(page[0]!.id))!.status).toBe("deleted");
      expect(await repository.list(code)).toHaveLength(5);
      await expect(repository.create(files[0]!)).rejects.toThrow();
    });
  });
}
contract(
  "in-memory storage metadata",
  () => new InMemoryStorageFileRepository(),
);
contract(
  "PostgreSQL storage metadata",
  () => new PostgresStorageFileRepository(database!.db),
  true,
);
