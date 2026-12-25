import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { resolveDatabaseConfig, type DatabaseOptions } from "./config.js";
import * as schema from "./schema.js";

export { schema };

export function createDatabase(config: DatabaseOptions) {
  const pool = new Pool(resolveDatabaseConfig(config));
  pool.on("error", (err) => {
    if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
      console.error("[MeetStack DB] Idle client error:", err.message);
    }
  });
  const db = drizzle(pool, { schema });
  return {
    db,
    pool,
    checkDbHealth: () => checkDbHealth(pool),
    close: () => pool.end(),
  };
}

export type Database = ReturnType<typeof createDatabase>["db"];

export async function checkDbHealth(
  pool: Pick<Pool, "query">,
): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
