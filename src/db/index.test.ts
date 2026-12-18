import { describe, expect, it } from "vitest";
import { resolvePgPoolConfig } from "./index";

describe("resolvePgPoolConfig (seam: DB pool configuration)", () => {
  it("applies serverless-safe defaults when pool env vars are unset", () => {
    const config = resolvePgPoolConfig(
      "postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
      {},
    );

    expect(config).toEqual({
      connectionString:
        "postgresql://user:pass@ep-demo-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
      max: 5,
      idleTimeoutMillis: 10_000,
    });
  });

  it("allows overriding max and idleTimeoutMillis via env vars and ignores invalid values", () => {
    expect(
      resolvePgPoolConfig("postgresql://localhost:5432/db", {
        PG_POOL_MAX: "8",
        PG_POOL_IDLE_TIMEOUT_MS: "20000",
      }),
    ).toEqual({
      connectionString: "postgresql://localhost:5432/db",
      max: 8,
      idleTimeoutMillis: 20_000,
    });

    expect(
      resolvePgPoolConfig("postgresql://localhost:5432/db", {
        PG_POOL_MAX: "0",
        PG_POOL_IDLE_TIMEOUT_MS: "not-a-number",
      }),
    ).toEqual({
      connectionString: "postgresql://localhost:5432/db",
      max: 5,
      idleTimeoutMillis: 10_000,
    });
  });
});
