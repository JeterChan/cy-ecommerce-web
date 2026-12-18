#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { SQL_INIT_FILES, resolveDbInitConfig } from "./cloud-init-lib.mjs";

const USAGE = `用法：
  DATABASE_URL=<postgresql-url> npm run cloud:init-db [-- --force]
  npm run cloud:init-db -- --from-terraform [--force]

選項：
  --from-terraform  從 infra/terraform 讀取 neon_database_url_direct 作為 DATABASE_URL
  --force           若資料庫已存在 products 資料表，仍強制重新套用全部 SQL
  -h, --help        顯示此說明

可選環境變數：
  STAFF_EMAIL       測試業主後台帳號信箱（與 STAFF_PASSWORD 同時設定時自動建立帳號）
  STAFF_PASSWORD    測試業主後台帳號密碼
  STAFF_NAME        測試業主顯示名稱（預設：駿英業主）
`;

function readTerraformOutput(name) {
  try {
    return execFileSync(
      "terraform",
      ["-chdir=infra/terraform", "output", "-raw", name],
      { encoding: "utf8" },
    ).trim();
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

  const { databaseUrl, force } = resolveDbInitConfig(env, argv);
  const client = new pg.Client({ connectionString: databaseUrl });

  await client.connect();
  try {
    const check = await client.query(
      "SELECT to_regclass('public.products') AS products_table",
    );
    const alreadyInitialized = Boolean(check.rows[0]?.products_table);

    if (alreadyInitialized && !force) {
      console.error(
        "偵測到資料庫已存在 products 資料表，為避免重複匯入已中止。若確認要重新套用，請加上 --force。",
      );
      process.exit(1);
    }

    for (const fileName of SQL_INIT_FILES) {
      const sqlPath = path.resolve(process.cwd(), "db", fileName);
      if (!fs.existsSync(sqlPath)) {
        throw new Error(`找不到 SQL 初始化檔案：${sqlPath}`);
      }
      const sqlContent = fs.readFileSync(sqlPath, "utf8");
      console.log(`→ 套用 ${fileName}...`);
      await client.query(sqlContent);
    }

    const { rows } = await client.query(
      "SELECT count(*)::int AS variant_count FROM product_variants",
    );
    console.log(
      `✓ 資料庫初始化完成（product_variants 共 ${rows[0].variant_count} 筆）。`,
    );
  } finally {
    await client.end();
  }

  if (env.STAFF_EMAIL && env.STAFF_PASSWORD) {
    console.log("→ 偵測到 STAFF_EMAIL／STAFF_PASSWORD，同步建立業主後台帳號...");
    execFileSync("node", ["scripts/seed-staff.mjs"], {
      stdio: "inherit",
      env: { ...env, DATABASE_URL: databaseUrl },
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
