import { beforeEach, describe, expect, it } from "vitest";
import { products, productVariants } from "@/db/schema";
import { updateAdminQuote } from "@/lib/admin-quotes";
import { createSubmittedQuote } from "@/lib/quotes";
import { GET } from "@/app/api/admin/quotes/route";
import {
  createAdminSessionCookieHeader,
  createJsonRequest,
  getTestDb,
  resetAllTestTables,
} from "@/test-utils/integration-db";

describe("GET /api/admin/quotes", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await GET(createJsonRequest("http://localhost:3000/api/admin/quotes"));
    expect(res.status).toBe(401);
  });

  it("lists and filters quotes by status and search query when authenticated", async () => {
    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-q-list", name: "尾牙禮品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "ADMQ-01",
        salePrice: "1200.00",
        status: "active",
      })
      .returning();

    const q1 = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "金旺企業",
      contactName: "吳經理",
      phone: "0910-111-222",
      email: "wu@jinwang.tw",
      shippingAddress: "台中市南屯區測試路 1 號",
      items: [{ variantId: variant.id, quantity: 3 }],
    });
    const q2 = await createSubmittedQuote(db, {
      customerType: "government",
      companyName: "彰化市公所",
      contactName: "林課長",
      landlinePhone: "04-722-2141",
      email: "lin@changhua.gov.tw",
      shippingAddress: "彰化市光復路 74 號",
      items: [{ variantId: variant.id, quantity: 5 }],
    });
    await updateAdminQuote(db, q2.id, { status: "quoted" });

    const cookie = createAdminSessionCookieHeader();

    const allRes = await GET(
      createJsonRequest("http://localhost:3000/api/admin/quotes", { cookie }),
    );
    expect(allRes.status).toBe(200);
    const allData = await allRes.json();
    expect(allData.total).toBe(2);
    expect(allData.statusCounts.submitted).toBe(1);
    expect(allData.statusCounts.quoted).toBe(1);

    const filteredRes = await GET(
      createJsonRequest("http://localhost:3000/api/admin/quotes?status=submitted&q=金旺", {
        cookie,
      }),
    );
    expect(filteredRes.status).toBe(200);
    const filteredData = await filteredRes.json();
    expect(filteredData.items).toHaveLength(1);
    expect(filteredData.items[0].id).toBe(q1.id);
  });
});
