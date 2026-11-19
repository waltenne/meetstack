import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDatabase } from "../src/db/client.js";
import { sessions } from "../src/db/schema.js";
import { PostgresRaffleRepository } from "../src/repositories/postgres-raffle-repository.js";

describe.skipIf(!process.env.MEETSTACK_TEST_DATABASE_URL)(
  "PostgreSQL domain guards",
  () => {
    it("does not expose a raffle row attached to another tool's session", async () => {
      const database = createDatabase({
        connectionString: process.env.MEETSTACK_TEST_DATABASE_URL,
      });
      const id = randomUUID();
      const code = randomBytes(3).toString("hex").toUpperCase();
      try {
        await database.db
          .insert(sessions)
          .values({ id, code, toolId: "live-presentations" });
        const repository = new PostgresRaffleRepository(database.db);
        await repository.registerSession({
          sessionId: id,
          title: "Legacy mismatched record",
        });
        expect(await repository.getSnapshot(code)).toBeUndefined();
      } finally {
        await database.db.delete(sessions).where(eq(sessions.id, id));
        await database.close();
      }
    });
  },
);
