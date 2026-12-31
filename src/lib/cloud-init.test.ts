import { describe, expect, it } from "vitest";
import {
  SQL_INIT_FILES,
  buildR2SyncArgs,
  isWhitelistedMediaPath,
  resolveDbInitConfig,
  resolveR2SyncConfig,
} from "../../scripts/cloud-init-lib.mjs";

describe("Cloud DB init & R2 sync script seams (Seam 4)", () => {
  it("lists all four SQL files in exact migration order", () => {
    expect(SQL_INIT_FILES).toEqual([
      "01_schema.sql",
      "02_seed_edm.sql",
      "03_staff_and_quote_token.sql",
      "04_order_form_fields.sql",
    ]);
  });

  it("throws a clear error when DATABASE_URL is missing for DB init", () => {
    expect(() => resolveDbInitConfig({}, [])).toThrow(/DATABASE_URL/);
  });

  it("parses DATABASE_URL and --force flag for DB init", () => {
    const config = resolveDbInitConfig(
      { DATABASE_URL: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require" },
      ["--force"],
    );
    expect(config).toEqual({
      databaseUrl: "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require",
      force: true,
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

  it("accepts only cropped_images image files in whitelist check", () => {
    expect(isWhitelistedMediaPath("202604/cropped_images/item-1.jpg")).toBe(true);
    expect(isWhitelistedMediaPath("202604/cropped_images/item-1.JPG")).toBe(true);
    expect(isWhitelistedMediaPath("202604/cropped_images/item-2.jpeg")).toBe(true);
    expect(isWhitelistedMediaPath("202604/cropped_images/item-3.PNG")).toBe(true);
    expect(isWhitelistedMediaPath("202604/cropped_images/item-4.webp")).toBe(true);
    expect(isWhitelistedMediaPath("cropped_images/single-edition.WEBP")).toBe(true);
    expect(isWhitelistedMediaPath("202604/cropped_images/sub/item-5.jpg")).toBe(true);
    expect(isWhitelistedMediaPath("202604\\cropped_images\\win-item.jpg")).toBe(true);

    expect(isWhitelistedMediaPath("202604/edm.pdf")).toBe(false);
    expect(isWhitelistedMediaPath("202604/cropped_images/source.pdf")).toBe(false);
    expect(isWhitelistedMediaPath("202604/cropped_images/metadata.json")).toBe(false);
    expect(isWhitelistedMediaPath("202604/cropped_images/items.csv")).toBe(false);
    expect(isWhitelistedMediaPath("202604/cropped_images/.DS_Store")).toBe(false);
    expect(isWhitelistedMediaPath("202604/other/item-1.jpg")).toBe(false);
    expect(isWhitelistedMediaPath("item-1.jpg")).toBe(false);
    expect(isWhitelistedMediaPath("202604/my_cropped_images/item-1.jpg")).toBe(false);
    expect(isWhitelistedMediaPath("202604/cropped_images_backup/item-1.jpg")).toBe(false);
    expect(isWhitelistedMediaPath("")).toBe(false);
  });

  it("builds aws s3 sync args with exclude-all whitelist and optional dryrun", () => {
    const baseArgs = buildR2SyncArgs({
      localRoot: "/tmp/edm-media",
      bucketName: "cy-ecommerce-web-staging-media",
      s3Endpoint: "https://acct123.r2.cloudflarestorage.com",
    });

    expect(baseArgs.slice(0, 8)).toEqual([
      "s3",
      "sync",
      "/tmp/edm-media",
      "s3://cy-ecommerce-web-staging-media",
      "--endpoint-url",
      "https://acct123.r2.cloudflarestorage.com",
      "--region",
      "auto",
    ]);

    const excludeAllIndex = baseArgs.indexOf("--exclude");
    expect(excludeAllIndex).toBeGreaterThan(-1);
    expect(baseArgs[excludeAllIndex + 1]).toBe("*");

    const includes = baseArgs
      .map((arg, index) => (arg === "--include" ? baseArgs[index + 1] : null))
      .filter((val): val is string => val !== null);

    expect(includes).toContain("cropped_images/*.jpg");
    expect(includes).toContain("cropped_images/*.JPG");
    expect(includes).toContain("*/cropped_images/*.jpg");
    expect(includes).toContain("*/cropped_images/*.JPG");
    expect(includes).toContain("cropped_images/*.jpeg");
    expect(includes).toContain("*/cropped_images/*.JPEG");
    expect(includes).toContain("cropped_images/*.png");
    expect(includes).toContain("*/cropped_images/*.PNG");
    expect(includes).toContain("cropped_images/*.webp");
    expect(includes).toContain("*/cropped_images/*.WEBP");

    expect(baseArgs).not.toContain("--dryrun");

    const dryRunArgs = buildR2SyncArgs({
      localRoot: "/tmp/edm-media",
      bucketName: "cy-ecommerce-web-staging-media",
      s3Endpoint: "https://acct123.r2.cloudflarestorage.com",
      dryRun: true,
    });
    expect(dryRunArgs.at(-1)).toBe("--dryrun");
  });
});
