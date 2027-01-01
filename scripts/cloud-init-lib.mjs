export const CATALOG_SEED_FILE = "02_seed_edm.sql";

export const SQL_INIT_FILES = [
  "01_schema.sql",
  "03_staff_and_quote_token.sql",
  "04_order_form_fields.sql",
];

export const ACTIVE_EDITION_FOLDERS = ["駿英-202701", "駿英-202609"];

const R2_MEDIA_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripTrailingSlash(url) {
  return url.replace(/\/+$/, "");
}

export function isWhitelistedMediaPath(relativePath, allowedFolders = ACTIVE_EDITION_FOLDERS) {
  if (typeof relativePath !== "string" || !relativePath) {
    return false;
  }
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const folderAlternation = allowedFolders
    .filter((folder) => typeof folder === "string" && folder.length > 0)
    .map((folder) => escapeRegExp(folder.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")))
    .join("|");
  const prefixPattern = folderAlternation ? `(?:(?:${folderAlternation})/)?` : "";
  const pattern = new RegExp(
    `^${prefixPattern}cropped_images/(?:.*/)?[^/]+\\.(?:jpe?g|png|webp)$`,
    "i",
  );
  return pattern.test(normalized);
}

function toCaseInsensitiveGlobExt(ext) {
  return ext.replace(/[a-z]/gi, (ch) => `[${ch.toLowerCase()}${ch.toUpperCase()}]`);
}

export function buildR2SyncArgs({
  localRoot,
  bucketName,
  s3Endpoint,
  dryRun = false,
  deleteExtraneous = false,
  editionFolders = ACTIVE_EDITION_FOLDERS,
}) {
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
    for (const folder of editionFolders) {
      args.push("--include", `${folder}/cropped_images/*${extPattern}`);
    }
  }

  if (deleteExtraneous) {
    args.push("--delete");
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
