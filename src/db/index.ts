import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

export type AppDb = NodePgDatabase<typeof schema>;

const DEFAULT_PG_POOL_MAX = 5;
const DEFAULT_PG_POOL_IDLE_TIMEOUT_MS = 10_000;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolvePgPoolConfig(
  connectionString: string,
  env: Record<string, string | undefined> = process.env,
): PoolConfig {
  return {
    connectionString,
    max: parsePositiveInt(env.PG_POOL_MAX, DEFAULT_PG_POOL_MAX),
    idleTimeoutMillis: parsePositiveInt(
      env.PG_POOL_IDLE_TIMEOUT_MS,
      DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
    ),
  };
}

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  appDb?: AppDb;
};

export function createDb(connectionString: string): { pool: Pool; db: AppDb } {
  const pool = new Pool(resolvePgPoolConfig(connectionString));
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
