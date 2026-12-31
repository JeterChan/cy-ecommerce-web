#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { CATALOG_SEED_FILE, resolveDbInitConfig } from "./cloud-init-lib.mjs";

const USAGE = `用法：
  DATABASE_URL=<postgresql-url> npm run db:seed:catalog [-- --force]
  npm run db:seed:catalog -- --from-terraform [--force]

選項：
  --from-terraform  從 infra/terraform 讀取 neon_database_url_direct 作為 DATABASE_URL
  --force           若資料表已有商品資料，仍強制重新套用 ${CATALOG_SEED_FILE}
  -h, --help        顯示此說明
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

  const { databaseUrl, force } = resolveDbInitConfig(env, argv);
  const seedPath = path.resolve(process.cwd(), "db", CATALOG_SEED_FILE);
  if (!fs.existsSync(seedPath)) {
    throw new Error(`找不到 Catalog Edition 種子檔案：${seedPath}`);
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const check = await client.query("SELECT to_regclass('public.product_variants') AS tbl");
    if (!check.rows[0]?.tbl) {
      throw new Error("尚未建立資料庫結構，請先執行 npm run db:migrate。");
    }

    const existing = await client.query(
      "SELECT count(*)::int AS variant_count FROM product_variants",
    );
    if (existing.rows[0].variant_count > 0 && !force) {
      console.log(
        `偵測到 product_variants 已有 ${existing.rows[0].variant_count} 筆資料，略過匯入（如需重新套用請加 --force）。`,
      );
      return;
    }

    console.log(`→ 套用 Catalog Edition 種子資料 ${CATALOG_SEED_FILE}...`);
    const sqlContent = fs.readFileSync(seedPath, "utf8");
    await client.query(sqlContent);

    const { rows } = await client.query(
      "SELECT count(*)::int AS variant_count FROM product_variants",
    );
    console.log(`✓ 種子資料匯入完成（product_variants 共 ${rows[0].variant_count} 筆）。`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("種子資料匯入失敗:", err.message || err);
  process.exit(1);
});
