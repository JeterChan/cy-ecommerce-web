export const CATALOG_SEED_FILE = "02_seed_edm.sql";

export const SQL_INIT_FILES = [
  "01_schema.sql",
  "03_staff_and_quote_token.sql",
  "04_order_form_fields.sql",
];

const R2_MEDIA_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
const WHITELISTED_MEDIA_PATH_RE = /(?:^|\/)cropped_images\/(?:.*\/)?[^/]+\.(?:jpe?g|png|webp)$/i;

function stripTrailingSlash(url) {
  return url.replace(/\/+$/, "");
}

export function isWhitelistedMediaPath(relativePath) {
  if (typeof relativePath !== "string" || !relativePath) {
    return false;
  }
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return WHITELISTED_MEDIA_PATH_RE.test(normalized);
}

function toCaseInsensitiveGlobExt(ext) {
  return ext.replace(/[a-z]/gi, (ch) => `[${ch.toLowerCase()}${ch.toUpperCase()}]`);
}

export function buildR2SyncArgs({ localRoot, bucketName, s3Endpoint, dryRun = false }) {
  const args = [
    "s3",
    "sync",
    localRoot,
    `s3://${bucketName}`,
    "--endpoint-url",
    s3Endpoint,
    "--region",
    "auto",
    "--exclude",
    "*",
  ];

  for (const ext of R2_MEDIA_EXTENSIONS) {
    const extPattern = toCaseInsensitiveGlobExt(ext);
    args.push(
      "--include",
      `cropped_images/*${extPattern}`,
      "--include",
      `*/cropped_images/*${extPattern}`,
    );
  }

  if (dryRun) {
    args.push("--dryrun");
  }

  return args;
}

export function resolveDbInitConfig(env = process.env, argv = []) {
  const databaseUrl = (env.DATABASE_URL ?? "").trim();
  if (!databaseUrl) {
    throw new Error(
      "缺少 DATABASE_URL 環境變數（可手動指定，或加上 --from-terraform 自動讀取 Terraform output）。",
    );
  }

  return {
    databaseUrl,
    force: argv.includes("--force"),
    skipSeed: argv.includes("--skip-seed"),
  };
}

export function resolveR2SyncConfig(env = process.env) {
  const bucketName = (env.R2_BUCKET_NAME ?? "").trim();
  if (!bucketName) {
    throw new Error(
      "缺少 R2_BUCKET_NAME 環境變數（可手動指定，或加上 --from-terraform 自動讀取 Terraform output）。",
    );
  }

  const s3Endpoint = stripTrailingSlash((env.R2_S3_ENDPOINT ?? "").trim());
  if (!s3Endpoint) {
    throw new Error(
      "缺少 R2_S3_ENDPOINT 環境變數（格式為 https://<account-id>.r2.cloudflarestorage.com）。",
    );
  }

  const publicBaseUrl = stripTrailingSlash((env.R2_PUBLIC_BASE_URL ?? "").trim());
  const localRoot = (env.MEDIA_LOCAL_ROOT ?? "/Users/jeterchan/Desktop/駿英EDM").trim();

  return {
    bucketName,
    s3Endpoint,
    publicBaseUrl,
    localRoot,
  };
}
