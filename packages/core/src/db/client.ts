import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { resolveDatabaseConfig, type DatabaseOptions } from "./config.js";
import * as schema from "./schema.js";

export { schema };

export interface DbPoolStats {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  poolErrors: number;
}

export function createDatabase(config: DatabaseOptions) {
  const pool = new Pool(resolveDatabaseConfig(config));
  let poolErrors = 0;
  pool.on("error", (err) => {
    poolErrors++;
    if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
      console.error("[MeetStack DB] Idle client error:", err.message);
    }
  });
  const db = drizzle(pool, { schema });
  return {
    db,
    pool,
    checkDbHealth: () => checkDbHealth(pool),
    getPoolStats: (): DbPoolStats => ({
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
      poolErrors,
    }),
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
