#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { resolveDbInitConfig } from "./cloud-init-lib.mjs";

const USAGE = `用法：
  DATABASE_URL=<postgresql-url> npm run cloud:init-db [-- --skip-seed] [--force]
  npm run cloud:init-db -- --from-terraform [--skip-seed] [--force]

選項：
  --from-terraform  從 infra/terraform 讀取 neon_database_url_direct 作為 DATABASE_URL
  --skip-seed       僅執行 drizzle-kit Schema Migration，不載入 Catalog Edition／Staff 種子資料
  --force           若資料表已有商品資料，仍強制重新套用 Catalog Edition 種子資料
  -h, --help        顯示此說明

可選環境變數：
  STAFF_EMAIL       測試業主後台帳號信箱（與 STAFF_PASSWORD 同時設定時自動建立帳號）
  STAFF_PASSWORD    測試業主後台帳號密碼
  STAFF_NAME        測試業主顯示名稱（預設：駿英業主）
`;

function readTerraformOutput(name) {
  try {
    return execFileSync("terraform", ["-chdir=infra/terraform", "output", "-raw", name], {
      encoding: "utf8",
    }).trim();
  } catch (err) {
    if (err?.code === "ENOENT") {
      throw new Error(
        "找不到 terraform 指令，請先安裝 Terraform 或改以手動指定 DATABASE_URL 環境變數。",
      );
    }
    throw new Error(
      `讀取 Terraform output (${name}) 失敗，請確認已於 infra/terraform 完成 apply：${err.message || err}`,
    );
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return;
  }

  const env = { ...process.env };

  if (argv.includes("--from-terraform") && !env.DATABASE_URL) {
    env.DATABASE_URL = readTerraformOutput("neon_database_url_direct");
  }

  const { databaseUrl, force, skipSeed } = resolveDbInitConfig(env, argv);
  const childEnv = { ...env, DATABASE_URL: databaseUrl };

  console.log("→ 執行 Schema Migration (drizzle-kit migrate)...");
  execFileSync("npx", ["drizzle-kit", "migrate"], {
    stdio: "inherit",
    env: childEnv,
  });

  if (skipSeed) {
    console.log("✓ 已套用 Schema Migration（--skip-seed：略過種子資料匯入）。");
    return;
  }

  const seedArgs = ["scripts/seed-catalog.mjs"];
  if (force) {
    seedArgs.push("--force");
  }
  console.log("→ 匯入 Catalog Edition 種子資料...");
  execFileSync("node", seedArgs, {
    stdio: "inherit",
    env: childEnv,
  });

  if (env.STAFF_EMAIL && env.STAFF_PASSWORD) {
    console.log("→ 偵測到 STAFF_EMAIL／STAFF_PASSWORD，同步建立業主後台帳號...");
    execFileSync("node", ["scripts/seed-staff.mjs"], {
      stdio: "inherit",
      env: childEnv,
    });
  } else {
    console.log(
      "提示：請接著執行 DATABASE_URL=<neon-url> npm run seed:staff -- --email <信箱> --password <強密碼> 建立後台帳號。",
    );
  }
}

main().catch((err) => {
  console.error("資料庫初始化失敗:", err.message || err);
  process.exit(1);
});
