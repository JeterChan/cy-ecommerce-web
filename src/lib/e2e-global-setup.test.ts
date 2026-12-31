import { beforeEach, describe, expect, it, vi } from "vitest";
import type pg from "pg";

const { execFileSyncMock } = vi.hoisted(() => ({
  execFileSyncMock: vi.fn(),
}));

vi.mock("node:child_process", () => ({
  execFileSync: execFileSyncMock,
}));

import { ensureSchemaApplied } from "../../e2e/global-setup";

function createFakePool(row: { mig_tbl: string | null; products_tbl: string | null }): pg.Pool {
  return {
    query: vi.fn().mockResolvedValue({ rows: [row] }),
  } as unknown as pg.Pool;
}

describe("ensureSchemaApplied", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws an explicit error when products exists without __drizzle_migrations", async () => {
    const pool = createFakePool({ mig_tbl: null, products_tbl: "products" });

    await expect(ensureSchemaApplied(pool)).rejects.toThrow(/__drizzle_migrations/);
    expect(execFileSyncMock).not.toHaveBeenCalled();
  });

  it("runs drizzle-kit migrate when the database is empty", async () => {
    const pool = createFakePool({ mig_tbl: null, products_tbl: null });

    await ensureSchemaApplied(pool);

    expect(execFileSyncMock).toHaveBeenCalledTimes(1);
    expect(execFileSyncMock).toHaveBeenCalledWith(
      "npx",
      ["drizzle-kit", "migrate"],
      expect.objectContaining({ stdio: "inherit" }),
    );
  });

  it("runs drizzle-kit migrate when __drizzle_migrations already exists", async () => {
    const pool = createFakePool({ mig_tbl: "__drizzle_migrations", products_tbl: "products" });

    await ensureSchemaApplied(pool);

    expect(execFileSyncMock).toHaveBeenCalledTimes(1);
  });
});
