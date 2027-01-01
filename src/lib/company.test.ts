import { afterEach, describe, expect, it, vi } from "vitest";

const ORIGINAL_ID = process.env.NEXT_PUBLIC_LINE_OA_ID;
const ORIGINAL_URL = process.env.NEXT_PUBLIC_LINE_OA_URL;

afterEach(() => {
  if (ORIGINAL_ID === undefined) {
    delete process.env.NEXT_PUBLIC_LINE_OA_ID;
  } else {
    process.env.NEXT_PUBLIC_LINE_OA_ID = ORIGINAL_ID;
  }
  if (ORIGINAL_URL === undefined) {
    delete process.env.NEXT_PUBLIC_LINE_OA_URL;
  } else {
    process.env.NEXT_PUBLIC_LINE_OA_URL = ORIGINAL_URL;
  }
  vi.resetModules();
});

describe("COMPANY_INFO config", () => {
  it("falls back to default LINE OA ID and URL when env vars are unset", async () => {
    delete process.env.NEXT_PUBLIC_LINE_OA_ID;
    delete process.env.NEXT_PUBLIC_LINE_OA_URL;
    vi.resetModules();

    const { COMPANY_INFO } = await import("@/lib/company");
    expect(COMPANY_INFO.name).toBe("駿英企業社");
    expect(COMPANY_INFO.catalogTitle).toBe("駿英企業社商品目錄");
    expect(COMPANY_INFO.lineOfficialId).toBe("@066bmnnh");
    expect(COMPANY_INFO.lineOfficialUrl).toBe("https://line.me/R/ti/p/%40066bmnnh");
  });

  it("allows overriding LINE OA ID and URL via NEXT_PUBLIC env vars", async () => {
    process.env.NEXT_PUBLIC_LINE_OA_ID = "@custom-oa";
    process.env.NEXT_PUBLIC_LINE_OA_URL = "https://lin.ee/custom";
    vi.resetModules();

    const { COMPANY_INFO } = await import("@/lib/company");
    expect(COMPANY_INFO.lineOfficialId).toBe("@custom-oa");
    expect(COMPANY_INFO.lineOfficialUrl).toBe("https://lin.ee/custom");
  });
});
