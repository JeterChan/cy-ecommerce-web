#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  ACTIVE_EDITION_FOLDERS,
  buildR2SyncArgs,
  isWhitelistedMediaPath,
  resolveR2SyncConfig,
} from "./cloud-init-lib.mjs";

const USAGE = `用法：
  AWS_ACCESS_KEY_ID=<id> AWS_SECRET_ACCESS_KEY=<secret> \\
  R2_BUCKET_NAME=<bucket> R2_S3_ENDPOINT=<endpoint> [R2_PUBLIC_BASE_URL=<url>] \\
  npm run cloud:sync-r2 [-- --dry-run] [--delete]

  AWS_ACCESS_KEY_ID=<id> AWS_SECRET_ACCESS_KEY=<secret> \\
  npm run cloud:sync-r2 -- --from-terraform [--dry-run] [--delete]

選項：
  --from-terraform  從 infra/terraform 自動讀取 r2_bucket_name、r2_s3_endpoint、r2_public_base_url
  --dry-run         僅預覽符合白名單的同步清單，不實際上傳或刪除，也不抽查公開網址
  --delete          刪除遠端符合同步白名單但本機不存在的物件（請先搭配 --dry-run 確認）
  -h, --help        顯示此說明

同步白名單：
  僅同步保留期別目錄（${ACTIVE_EDITION_FOLDERS.join("、")}）內 cropped_images/ 的
  .jpg、.jpeg、.png、.webp（含大小寫副檔名）；其餘目錄與 .pdf、.json、.csv、.DS_Store
  等非圖片檔案一律排除。

環境變數：
  AWS_ACCESS_KEY_ID      R2 S3 API Access Key ID（必填）
  AWS_SECRET_ACCESS_KEY  R2 S3 API Secret Access Key（必填）
  MEDIA_LOCAL_ROOT       本機商品裁切圖根目錄（預設：/Users/jeterchan/Desktop/駿英EDM）
`;

function readTerraformOutput(name) {
  try {
    return execFileSync("terraform", ["-chdir=infra/terraform", "output", "-raw", name], {
      encoding: "utf8",
    }).trim();
  } catch (err) {
    if (err?.code === "ENOENT") {
      throw new Error(
        "找不到 terraform 指令，請先安裝 Terraform 或改以手動指定 R2_BUCKET_NAME / R2_S3_ENDPOINT / R2_PUBLIC_BASE_URL 環境變數。",
      );
    }
    throw new Error(
      `讀取 Terraform output (${name}) 失敗，請確認已於 infra/terraform 完成 apply：${err.message || err}`,
    );
  }
}

function findFirstImageRelativePath(rootDir, currentDir = rootDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      const nested = findFirstImageRelativePath(rootDir, fullPath);
      if (nested) return nested;
    } else {
      const relativePath = path.relative(rootDir, fullPath).split(path.sep).join("/");
      if (isWhitelistedMediaPath(relativePath)) {
        return relativePath;
      }
    }
  }
  return null;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return;
  }

  const dryRun = argv.includes("--dry-run");
  const deleteExtraneous = argv.includes("--delete");
  const env = { ...process.env };

  if (argv.includes("--from-terraform")) {
    if (!env.R2_BUCKET_NAME) {
      env.R2_BUCKET_NAME = readTerraformOutput("r2_bucket_name");
    }
    if (!env.R2_S3_ENDPOINT) {
      env.R2_S3_ENDPOINT = readTerraformOutput("r2_s3_endpoint");
    }
    if (!env.R2_PUBLIC_BASE_URL) {
      env.R2_PUBLIC_BASE_URL = readTerraformOutput("r2_public_base_url");
    }
  }

  const { bucketName, s3Endpoint, publicBaseUrl, localRoot } = resolveR2SyncConfig(env);

  if (!fs.existsSync(localRoot)) {
    throw new Error(`找不到本機圖片目錄：${localRoot}`);
  }

  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    throw new Error("缺少 R2 S3 API 憑證（請設定 AWS_ACCESS_KEY_ID 與 AWS_SECRET_ACCESS_KEY）。");
  }

  const awsArgs = buildR2SyncArgs({ localRoot, bucketName, s3Endpoint, dryRun, deleteExtraneous });

  console.log(`→ 同步 ${localRoot} 至 s3://${bucketName} (${s3Endpoint})...`);
  try {
    execFileSync("aws", awsArgs, { stdio: "inherit", env });
  } catch (err) {
    if (err?.code === "ENOENT") {
      throw new Error(
        "找不到 aws CLI，請先安裝 AWS CLI v2（macOS 可執行 brew install awscli）後再試。",
      );
    }
    throw err;
  }

  if (!dryRun && publicBaseUrl) {
    const sampleRel = findFirstImageRelativePath(localRoot);
    if (sampleRel) {
      const encodedPath = sampleRel
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const probeUrl = `${publicBaseUrl}/${encodedPath}`;
      const res = await fetch(probeUrl, { method: "HEAD" });
      if (res.status !== 200) {
        throw new Error(`公開圖片抽查失敗：HTTP ${res.status} (${probeUrl})`);
      }
      console.log(`✓ 公開圖片抽查通過（HTTP ${res.status}）：${probeUrl}`);
    }
  } else if (!dryRun && !publicBaseUrl) {
    console.log("提示：未設定 R2_PUBLIC_BASE_URL，略過公開圖片 HTTP 200 抽查。");
  }
}

main().catch((err) => {
  console.error("R2 圖片同步失敗:", err.message || err);
  process.exit(1);
});
