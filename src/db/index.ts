import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type AppDb = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  appDb?: AppDb;
};

export function createDb(connectionString: string): { pool: Pool; db: AppDb } {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export function getDb(): AppDb {
  if (!globalForDb.appDb) {
    const url =
      process.env.DATABASE_URL ??
      "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce";
    const { pool, db } = createDb(url);
    globalForDb.pgPool = pool;
    globalForDb.appDb = db;
  }
  return globalForDb.appDb;
}
