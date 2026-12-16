#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith("--")) {
        args[key] = val;
        i += 1;
      }
    }
  }
  return args;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

async function main() {
  loadEnvLocal();
  const args = parseArgs(process.argv.slice(2));
  const email = (args.email || process.env.STAFF_EMAIL || "").trim().toLowerCase();
  const password = args.password || process.env.STAFF_PASSWORD || "";
  const name = (args.name || process.env.STAFF_NAME || "駿英業主").trim();

  if (!email || !password) {
    console.error(
      "用法: npm run seed:staff -- --email owner@junying.tw --password <密碼> [--name 駿英業主]",
    );
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("缺少 DATABASE_URL 環境變數");
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: databaseUrl });
  try {
    const passwordHash = hashPassword(password);
    const { rows } = await pool.query(
      `
      INSERT INTO staff_users (email, password_hash, name, is_active, updated_at)
      VALUES ($1, $2, $3, true, now())
      ON CONFLICT (email)
      DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        name = EXCLUDED.name,
        is_active = true,
        updated_at = now()
      RETURNING id, email, name
      `,
      [email, passwordHash, name],
    );
    console.log(
      `✓ 已建立／重設業主帳號：${rows[0].email}（${rows[0].name}，id=${rows[0].id}）`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("建立業主帳號失敗:", err);
  process.exit(1);
});
