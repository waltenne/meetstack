import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "./client.js";
import { databaseOptionsFromEnv } from "./config.js";

const options = databaseOptionsFromEnv(process.env);
if (!options) throw new Error("DATABASE_URL is required for migrations");
const database = createDatabase({ ...options, max: 1 });
try {
  await migrate(database.db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
} finally {
  await database.close();
}
