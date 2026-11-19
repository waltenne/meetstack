import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema.js";

export { schema };

export function createDatabase(config: PoolConfig) {
  const pool = new Pool({
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
    ...config,
  });
  pool.on("error", () => undefined);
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
