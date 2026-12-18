import pg from "pg";
import { E2E_DATABASE_URL, E2E_FIXTURES } from "./e2e-db";

export default async function globalTeardown(): Promise<void> {
  const pool = new pg.Pool({ connectionString: E2E_DATABASE_URL });
  try {
    await pool.query("DELETE FROM quotes WHERE share_token NOT IN ($1, $2)", [
      E2E_FIXTURES.expiredQuoteToken,
      E2E_FIXTURES.cancelledQuoteToken,
    ]);
  } finally {
    await pool.end();
  }
}
