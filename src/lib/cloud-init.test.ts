import { describe, expect, it } from "vitest";
import {
  CATALOG_SEED_FILE,
  SQL_INIT_FILES,
  resolveDbInitConfig,
  resolveR2SyncConfig,
} from "../../scripts/cloud-init-lib.mjs";

describe("Cloud DB init & R2 sync script seams (Seam 4)", () => {
  it("separates legacy schema SQL files from the catalog seed file", () => {
    expect(CATALOG_SEED_FILE).toBe("02_seed_edm.sql");
    expect(SQL_INIT_FILES).toEqual([
      "01_schema.sql",
      "03_staff_and_quote_token.sql",
      "04_order_form_fields.sql",
    ]);
  });

  it("throws a clear error when DATABASE_URL is missing for DB init", () => {
    expect(() => resolveDbInitConfig({}, [])).toThrow(/DATABASE_URL/);
  });

  it("parses DATABASE_URL, --force, and --skip-seed flags for DB init", () => {
    const config = resolveDbInitConfig(
      { DATABASE_URL: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require" },
      ["--force", "--skip-seed"],
    );
    expect(config).toEqual({
      databaseUrl: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require",
      force: true,
      skipSeed: true,
    });
  });

  it("throws a clear error when R2 sync required settings are missing", () => {
    expect(() => resolveR2SyncConfig({})).toThrow(/R2_BUCKET_NAME/);
    expect(() => resolveR2SyncConfig({ R2_BUCKET_NAME: "cy-ecommerce-web-staging-media" })).toThrow(
      /R2_S3_ENDPOINT/,
    );
  });

  it("resolves R2 sync config with normalized public URL and local media root", () => {
    const config = resolveR2SyncConfig({
      R2_BUCKET_NAME: "cy-ecommerce-web-staging-media",
      R2_S3_ENDPOINT: "https://acct123.r2.cloudflarestorage.com/",
      R2_PUBLIC_BASE_URL: "https://pub-demo.r2.dev/",
      MEDIA_LOCAL_ROOT: "/tmp/edm-media",
    });

    expect(config).toEqual({
      bucketName: "cy-ecommerce-web-staging-media",
      s3Endpoint: "https://acct123.r2.cloudflarestorage.com",
      publicBaseUrl: "https://pub-demo.r2.dev",
      localRoot: "/tmp/edm-media",
    });
  });
});
